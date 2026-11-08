/** Verify the Vercel workload identity. This is NOT visitor authentication or
 * proof of Hobby plan, unused quota, account eligibility, or Kiro account state.
 * No static Vercel API token or long-lived credential is read or generated.
 */
import { PilotError } from './hosted_pilot_journal.mjs';
const fail = () => { throw new PilotError('deployment_scope_unverified'); };
export function createDeploymentVerifier({scope, teamSlug, jwtVerify, createRemoteJWKSet, getToken} = {}) {
  if (!scope || !/^team_[A-Za-z0-9_-]+$/.test(scope.teamId || '') ||
      !/^prj_[A-Za-z0-9_-]+$/.test(scope.projectId || '') ||
      !/^[a-z0-9][a-z0-9-]{0,99}$/.test(scope.projectName || '') ||
      typeof teamSlug !== 'string' || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(teamSlug) ||
      ![jwtVerify, createRemoteJWKSet, getToken].every(x => typeof x === 'function')) fail();
  const expected = Object.freeze({...scope});
  const issuer = `https://oidc.vercel.com/${teamSlug}`;
  const audience = `https://vercel.com/${teamSlug}`;
  const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks`));
  return async () => {
    try {
      // OIDC must be obtained within the active request, not at module load.
      const token = await getToken();
      if (typeof token !== 'string' || token.length < 80 || token.length > 16384) fail();
      const {payload} = await jwtVerify(token, jwks, {issuer, audience, algorithms: ['RS256'],
        requiredClaims: ['exp', 'iat', 'sub', 'owner_id', 'project_id', 'environment']});
      if (payload.owner_id !== expected.teamId || payload.project_id !== expected.projectId ||
          payload.environment !== 'preview' ||
          payload.sub !== `owner:${teamSlug}:project:${expected.projectName}:environment:preview` ||
          !Number.isSafeInteger(payload.exp) || !Number.isSafeInteger(payload.iat)) fail();
      return Object.freeze({teamId: expected.teamId, projectId: expected.projectId});
    } catch { fail(); }
  };
}
export async function createOfficialDeploymentVerifier(config) {
  const {jwtVerify, createRemoteJWKSet} = await import('jose');
  const {getVercelOidcToken} = await import('@vercel/functions/oidc');
  return createDeploymentVerifier({...config, jwtVerify, createRemoteJWKSet, getToken: getVercelOidcToken});
}
