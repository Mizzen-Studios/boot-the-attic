"""Compare an independently mapped pad inventory with a KiCad schematic.

The observed input is JSON: { "groups": [[["R1","1"],["C1","2"]], ...] }.
Each group denotes one electrically connected conductor, including singleton
isolated pads. Use schematic pin identifiers after independently mapping
physical pads, vias, and footprints. Do not group by labels or omit isolated
pads. This tool checks connectivity, not geometry or inventory provenance.
"""

import argparse
from collections import defaultdict
import json
from pathlib import Path
from typing import TypedDict
import xml.etree.ElementTree as ET

Pin = tuple[str, str]
Group = frozenset[Pin]
MAX_INPUT = 8_000_000


class ConnectivityReport(TypedDict):
    missingPins: list[Pin]
    unexpectedPins: list[Pin]
    opens: dict[str, list[str]]
    shorts: dict[str, list[str]]


def read_input(path: Path) -> bytes:
    with path.open("rb") as stream:
        data = stream.read(MAX_INPUT + 1)
    if len(data) > MAX_INPUT:
        raise ValueError(f"{path.name} exceeds the input limit")
    return data


def pin_pair(ref: object, number: object) -> Pin:
    if not isinstance(ref, str) or not isinstance(number, str) or not ref or not number:
        raise ValueError("A pin must have a nonempty reference and pin number")
    return ref, number


def schematic_nets(xml: bytes) -> dict[str, Group]:
    if b"<!DOCTYPE" in xml.upper() or b"<!ENTITY" in xml.upper() or b"\x00" in xml:
        raise ValueError("Expected a plain UTF-8 KiCad XML netlist")
    root = ET.fromstring(xml)
    if root.tag != "export" or len(root.findall("nets")) != 1:
        raise ValueError("Expected one KiCad XML nets section")
    nets: dict[str, Group] = {}
    section = root.find("nets")
    assert section is not None
    for net in section:
        if net.tag != "net":
            raise ValueError("Unexpected entry in KiCad XML nets section")
        name = net.get("name")
        if not name or name in nets or any(node.tag != "node" for node in net):
            raise ValueError("Invalid or duplicate net")
        pins = [pin_pair(node.get("ref"), node.get("pin")) for node in net]
        if not pins or len(set(pins)) != len(pins):
            raise ValueError(f"Empty net or repeated pin on {name}")
        nets[name] = frozenset(pins)
    if not nets:
        raise ValueError("Schematic has no nets")
    group_index(nets)
    return nets


def observed_groups(data: object) -> dict[str, Group]:
    if not isinstance(data, dict) or set(data) != {"groups"} or not isinstance(data["groups"], list):
        raise ValueError("Expected a JSON object containing a groups array")
    groups: dict[str, Group] = {}
    for index, group in enumerate(data["groups"], start=1):
        if not isinstance(group, list) or not group:
            raise ValueError(f"Empty or invalid group {index}")
        pins = []
        for pin in group:
            if not isinstance(pin, list) or len(pin) != 2:
                raise ValueError(f"Invalid pin in group {index}")
            pins.append(pin_pair(*pin))
        if len(set(pins)) != len(pins):
            raise ValueError(f"Duplicate pin in group {index}")
        groups[str(index)] = frozenset(pins)
    if not groups:
        raise ValueError("Observed data has no groups")
    group_index(groups)
    return groups


def group_index(groups: dict[str, Group]) -> dict[Pin, str]:
    index: dict[Pin, str] = {}
    for group, pins in groups.items():
        for pin in pins:
            if pin in index:
                raise ValueError(f"Pin {pin[0]}:{pin[1]} appears in more than one group")
            index[pin] = group
    return index


def compare(expected: dict[str, Group], observed: dict[str, Group]) -> ConnectivityReport:
    expected_index, observed_index = group_index(expected), group_index(observed)
    expected_to_observed: dict[str, set[str]] = defaultdict(set)
    observed_to_expected: dict[str, set[str]] = defaultdict(set)
    for pin in expected_index.keys() & observed_index.keys():
        net, group = expected_index[pin], observed_index[pin]
        expected_to_observed[net].add(group)
        observed_to_expected[group].add(net)
    return {
        "missingPins": sorted(expected_index.keys() - observed_index.keys()),
        "unexpectedPins": sorted(observed_index.keys() - expected_index.keys()),
        "opens": {net: sorted(groups, key=int) for net, groups in sorted(expected_to_observed.items())
                  if len(groups) > 1},
        "shorts": {group: sorted(nets) for group, nets in sorted(observed_to_expected.items(), key=lambda item: int(item[0]))
                   if len(nets) > 1},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("schematic", type=Path, help="KiCad XML netlist (schematic, not layout)")
    parser.add_argument("observed", type=Path, help="independent, physically mapped conductor groups")
    args = parser.parse_args()
    try:
        report = compare(
            schematic_nets(read_input(args.schematic)),
            observed_groups(json.loads(read_input(args.observed))),
        )
    except (ET.ParseError, OSError, ValueError) as exc:
        parser.exit(2, f"Connectivity evidence rejected: {exc}\n")
    print(json.dumps(report, indent=2))
    if any(report.values()):
        parser.exit(1)


if __name__ == "__main__":
    main()
