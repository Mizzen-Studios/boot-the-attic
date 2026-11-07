#!/usr/bin/env python3
"""Optional one-event native Kiro CI review; no gateway, watcher or automatic send.

Crew's documented triggers do not expose our required per-turn safety controls.
This uses the existing isolated ACP adapter instead. All live use is opt-in.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import sys
import uuid

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'kiroween-acp-bridge'))
from private_kiro import (ACP, MAX_OUTPUT, BridgeError, PrivateKiro, Profile, directory,
                          invalid_constant, read_private_file, strict_object)
from run_kiro_offline import child_environment, source_identity, suites

PURPOSE = 'review-local-kiro-learning-ci-v1'
MAX_AGE_SECONDS = 24 * 3600
COOLDOWN_SECONDS = 15 * 60
MAX_DAILY_ATTEMPTS = 3
MAX_RECEIPT_BYTES = MAX_OUTPUT * 6 + 10000  # Worst-case JSON escaping plus metadata.
STATUSES = {'passed', 'failed', 'timeout', 'incomplete_skips'}


class ReviewError(ValueError):
    pass


def encoded(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()


def digest(value):
    return hashlib.sha256(encoded(value)).hexdigest()


def utcnow():
    return datetime.now(timezone.utc)


def date(value):
    if not isinstance(value, str) or len(value) > 40:
        raise ReviewError('invalid_timestamp')
    try:
        result = datetime.fromisoformat(value)
        if result.tzinfo is None or result.utcoffset().total_seconds() != 0:
            raise ValueError()
        return result
    except (ValueError, TypeError):
        raise ReviewError('invalid_timestamp') from None


def read_json(path, limit=128000):
    path = Path(path).absolute()
    if any(p.is_symlink() for p in (path, *path.parents)):
        raise ReviewError('symlink_input_rejected')
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_size > limit:
            raise ReviewError('input_not_bounded_regular_file')
        raw = stream.read(limit + 1)
    if len(raw) > limit:
        raise ReviewError('input_too_large')
    value = json.loads(raw.decode('utf-8'), object_pairs_hook=strict_object,
                       parse_constant=invalid_constant)
    if not isinstance(value, dict):
        raise ReviewError('input_not_object')
    return value


def write_new(path, value):
    path = Path(path).absolute()
    if any(p.is_symlink() for p in (path, *path.parents)):
        raise ReviewError('symlink_output_rejected')
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(encoded(value) + b'\n')
        stream.flush()
        os.fsync(stream.fileno())


def event_from_report(report):
    if (type(report.get('schemaVersion')) is not int or report['schemaVersion'] != 1
            or report.get('status') not in ('passed', 'failed')
            or any(report.get(key) is not False for key in ('liveKiroInferencePerformed',
                  'realBrowserAcceptancePerformed', 'cloudCiEnabled', 'billingOrCredentialsChanged'))):
        raise ReviewError('completed_offline_report_required')
    start, end = report.get('sourceAtStart'), report.get('sourceAtEnd')
    if (not isinstance(start, dict) or not isinstance(end, dict)
            or not isinstance(start.get('commit'), str)
            or not re.fullmatch(r'[a-f0-9]{40,64}', start['commit'])
            or start.get('commit') != end.get('commit')
            or start.get('workingTreeDirty') is not False or end.get('workingTreeDirty') is not False):
        raise ReviewError('same_clean_commit_required')
    if date(report.get('completedAt')) < date(report.get('startedAt')):
        raise ReviewError('invalid_report_time_order')
    rows = report.get('suites')
    expected = suites()
    if not isinstance(rows, list) or len(rows) != len(expected):
        raise ReviewError('full_suite_report_required')
    summary = []
    for row, known in zip(rows, expected):
        if (not isinstance(row, dict) or row.get('name') != known.name
                or row.get('command') != list(known.command) or row.get('cwd') != known.cwd
                or not isinstance(row.get('status'), str) or row['status'] not in STATUSES):
            raise ReviewError('suite_contract_mismatch')
        code = row.get('exitCode')
        if (code is not None and type(code) is not int) or (row['status'] in ('passed', 'incomplete_skips') and code != 0):
            raise ReviewError('invalid_suite_exit')
        if row['status'] == 'failed' and code == 0:
            raise ReviewError('invalid_suite_exit')
        # Never forward logs, arbitrary evidence labels, commands, paths or raw errors.
        summary.append({'name': known.name, 'status': row['status'], 'scope': known.evidence})
    overall = 'passed' if all(row['status'] == 'passed' for row in summary) else 'failed'
    if overall != report['status']:
        raise ReviewError('overall_status_mismatch')
    return {'kind': PURPOSE, 'commit': start['commit'], 'completedAt': report['completedAt'],
            'status': overall, 'suites': summary}


def validate_event(event, now):
    if not isinstance(event, dict) or set(event) != {'kind', 'commit', 'completedAt', 'status', 'suites'}:
        raise ReviewError('invalid_event')
    if event['kind'] != PURPOSE or not isinstance(event['commit'], str) or not re.fullmatch(r'[a-f0-9]{40,64}', event['commit']):
        raise ReviewError('invalid_event')
    elapsed = (now - date(event['completedAt'])).total_seconds()
    if not 0 <= elapsed <= MAX_AGE_SECONDS:
        raise ReviewError('stale_or_future_event')
    expected = suites()
    rows = event['suites']
    if not isinstance(rows, list) or len(rows) != len(expected):
        raise ReviewError('invalid_event_suites')
    for row, known in zip(rows, expected):
        if not isinstance(row, dict) or set(row) != {'name', 'status', 'scope'} or row.get('name') != known.name or row.get('scope') != known.evidence or not isinstance(row.get('status'), str) or row['status'] not in STATUSES:
            raise ReviewError('invalid_event_suites')
    overall = 'passed' if all(row['status'] == 'passed' for row in rows) else 'failed'
    if event['status'] != overall:
        raise ReviewError('invalid_event_status')


def packet_for(event, now=None):
    validate_event(event, now or utcnow())
    prompt = (
        'Review this completed local Second Life retro-workbench Kiro/Learning CI event. '
        'Use only the supplied test summary. Return a concise developer review with: '
        '1. observed result; 2. the most important unverified behavior; '
        '3. one small next development task with acceptance checks. '
        'Prioritize any failed or incomplete suite. Do not invent a failure cause without logs. '
        'Fake ACP/model fixtures do not prove real Kiro access; CPU tests do not prove browser acceptance. '
        'Do not claim authorship of tested code. Do not use tools, fetch files, run commands, '
        'change code, post comments, deploy, purchase or create credentials. '
        'This is an advisory text response for the owner, not approval to merge or publish.\n'
        + encoded(event).decode())
    body = {'schemaVersion': 1, 'status': 'prepared_not_sent', 'route': 'native-kiro-acp',
            'event': event, 'eventId': digest({'kind': PURPOSE, 'commit': event['commit']}),
            'prompt': prompt, 'maxPrompts': 1, 'maxIncrementalCost': 0,
            'usageReportingMayLag': True, 'liveEntitlementVerified': False}
    return {**body, 'consentSha256': digest(body)}


def validate_packet(packet, now):
    if not isinstance(packet, dict) or encoded(packet) != encoded(packet_for(packet.get('event'), now)):
        raise ReviewError('packet_changed_or_unsupported')


def check_checkout(commit):
    identity = source_identity(child_environment(Path('/tmp')))
    if identity.get('commit') != commit or identity.get('workingTreeDirty') is not False:
        raise ReviewError('checkout_must_match_clean_event_commit')


def existing_profile(root):
    root = Path(root).absolute()
    if any(p.is_symlink() for p in (root, *root.parents)):
        raise ReviewError('profile_symlink_rejected')
    root = root.resolve(strict=True)
    if root.is_relative_to(ROOT) or ROOT.is_relative_to(root):
        raise ReviewError('profile_must_be_outside_checkout')
    directory(root)
    if read_private_file(root / '.second-life-profile', 64) != 'second-life-private-v1\n':
        raise ReviewError('existing_isolated_profile_required')
    return root


class Ledger:
    """Fixed host/profile ledger, exclusive lock, fsynced reservation before ACP.

    This is replay protection, not protection against a malicious OS owner.
    Reserved/uncertain entries block all new events until manually reconciled.
    """
    def __init__(self, profile_root):
        profile_root = Path(profile_root).resolve(strict=True)
        key = hashlib.sha256(str(profile_root).encode()).hexdigest()[:24]
        self.path = profile_root.parent / ('.second-life-ci-' + key)
        if not self.path.exists():
            self.path.mkdir(mode=0o700)
            parent_fd = os.open(self.path.parent, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(parent_fd)
            finally:
                os.close(parent_fd)
        directory(self.path)
        self.fd = os.open(self.path / '.lock', os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        try:
            info = os.fstat(self.fd)
            if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
                raise ReviewError('unsafe_ledger_lock')
            fcntl.flock(self.fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BaseException:
            os.close(self.fd)
            raise

    def reserve(self, packet, now):
        records = []
        for path in self.path.glob('*.json'):
            read_private_file(path, MAX_RECEIPT_BYTES)
            record = read_json(path, MAX_RECEIPT_BYTES)
            if not isinstance(record.get('status'), str) or record['status'] not in ('completed', 'blocked_before_prompt', 'reserved', 'sent_or_uncertain', 'completed_usage_unverified', 'cleanup_unconfirmed'):
                raise ReviewError('invalid_ledger')
            date(record.get('attemptedAt'))
            records.append(record)
        if any(row['status'] not in ('completed', 'blocked_before_prompt') for row in records):
            raise ReviewError('unresolved_prior_attempt')
        if records and any((now - date(row['attemptedAt'])).total_seconds() < COOLDOWN_SECONDS for row in records):
            raise ReviewError('usage_lag_cooldown')
        if sum(date(row['attemptedAt']).date() == now.date() for row in records) >= MAX_DAILY_ATTEMPTS:
            raise ReviewError('daily_attempt_limit')
        self.target = self.path / (packet['eventId'] + '.json')
        record = {'schemaVersion': 1, 'eventId': packet['eventId'], 'commit': packet['event']['commit'],
                  'consentSha256': packet['consentSha256'], 'attemptedAt': now.isoformat(),
                  'status': 'reserved', 'promptMayHaveBeenSent': False, 'usageReportingMayLag': True}
        write_new(self.target, record)
        self.sync()
        return record

    def sync(self):
        fd = os.open(self.path, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)

    def save(self, record):
        temporary = self.path / ('.update-' + uuid.uuid4().hex)
        write_new(temporary, record)
        os.replace(temporary, self.target)
        self.sync()

    def close(self):
        os.close(self.fd)


class CapturingACP(ACP):
    """Persist a complete answer before postflight usage or cleanup can fail."""
    def __init__(self, profile, on_complete):
        self.on_complete = on_complete
        super().__init__(profile)

    def request(self, method, params, timeout=25):
        result, answer = super().request(method, params, timeout)
        if method == 'session/prompt' and result.get('stopReason') == 'end_turn' and isinstance(answer, str) and answer.strip():
            self.on_complete(answer)
        return result, answer


def live_client(profile_root, cli, on_complete):
    profile = Profile(profile_root, cli)
    try:
        client = PrivateKiro(profile, factory=lambda profile: CapturingACP(profile, on_complete))
        client.max_prompts = 1
        return client, profile
    except BaseException:
        profile.close()
        raise


def run_review(packet, profile_root, cli, consent, enabled=False, acknowledge_lag=False,
               *, now=None, factory=live_client):
    # Gate before profile access, credential-bearing process, or ledger creation.
    if enabled is not True or acknowledge_lag is not True:
        raise ReviewError('disabled_explicit_enable_and_usage_lag_ack_required')
    now = now or utcnow()
    validate_packet(packet, now)
    if not isinstance(consent, str) or consent != packet['consentSha256']:
        raise ReviewError('exact_packet_consent_required')
    check_checkout(packet['event']['commit'])
    root = existing_profile(profile_root)
    ledger = Ledger(root)
    client = profile = None
    record = None
    try:
        record = ledger.reserve(packet, now)
        def retain_answer(answer):
            record['response'] = answer
            record['responseSha256'] = hashlib.sha256(answer.encode()).hexdigest()
            ledger.save(record)

        client, profile = factory(root, cli, retain_answer)
        before = client.connect()  # Native capabilities, Free usage and tool policy.
        record['freeCreditsBefore'] = before['freeCredits']
        record['status'] = 'sent_or_uncertain'
        record['promptMayHaveBeenSent'] = True
        ledger.save(record)  # Persist BEFORE session/prompt; never retry ambiguity.
        result = client.prompt({'text': packet['prompt'], 'requestId': str(uuid.uuid4()), 'consent': True})
        record['response'] = result['text']  # Advisory text only. Never execute it.
        record['freeCreditsAfter'] = result['status']['freeCredits']
        record['status'] = 'completed' if result['status']['state'] == 'ready' else 'completed_usage_unverified'
        record['responseSha256'] = hashlib.sha256(result['text'].encode()).hexdigest()
        ledger.save(record)
    except BaseException as error:
        if record is not None:
            if record['status'] == 'reserved':
                record['status'] = 'blocked_before_prompt'
            record['errorCode'] = error.code if isinstance(error, BridgeError) else type(error).__name__
            ledger.save(record)
        raise
    finally:
        try:
            if client:
                client.shutdown()
        except BaseException:
            if record is not None:
                record['status'] = 'cleanup_unconfirmed'
                ledger.save(record)
            # Keep the profile lock until process exit if cleanup is uncertain.
            raise
        else:
            if profile:
                profile.close()
        finally:
            ledger.close()
    return record


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='action', required=True)
    prepare = sub.add_parser('prepare', help='Offline: make one bounded CI-completed review packet')
    prepare.add_argument('--report', type=Path, required=True)
    prepare.add_argument('--output', type=Path, required=True)
    run = sub.add_parser('run', help='Disabled unless exact live consent and host prerequisites are supplied')
    run.add_argument('--packet', type=Path, required=True)
    run.add_argument('--profile', type=Path, required=True)
    run.add_argument('--cli', type=Path, required=True)
    run.add_argument('--enable-live', action='store_true')
    run.add_argument('--ack-usage-may-lag', action='store_true')
    run.add_argument('--consent-sha256')
    args = parser.parse_args(argv)
    try:
        if args.action == 'prepare':
            packet = packet_for(event_from_report(read_json(args.report)))
            check_checkout(packet['event']['commit'])
            write_new(args.output, packet)
            print('Prepared only. Review the entire packet before approving its consentSha256. No Kiro call.')
        else:
            if not args.enable_live or not args.ack_usage_may_lag:
                raise ReviewError('disabled_explicit_enable_and_usage_lag_ack_required')
            record = run_review(read_json(args.packet), args.profile, args.cli,
                                args.consent_sha256, args.enable_live, args.ack_usage_may_lag)
            print(json.dumps({key: record[key] for key in ('status', 'eventId', 'promptMayHaveBeenSent')}))
        return 0
    except (ReviewError, BridgeError, OSError, ValueError, RecursionError) as error:
        # No raw CLI exceptions, host paths, credentials or model output in CI logs.
        code = error.code if isinstance(error, BridgeError) else str(error) if isinstance(error, ReviewError) else type(error).__name__
        print('Stopped: ' + code + '. No automatic retry.', file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
