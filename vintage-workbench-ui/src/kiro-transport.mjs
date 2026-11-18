// Shared private-service boundary. No retries, persistence or account actions here.
export function isLocalKiroPage(location) {
  return location?.protocol === 'http:' && location?.hostname === '127.0.0.1';
}
export function fetchKiroService({location, fetcher, token, route, body}) {
  if (!isLocalKiroPage(location)) throw Error('The private Kiro service requires its local 127.0.0.1 page. Nothing was sent.');
  if (!['status', 'login', 'connect', 'disconnect', 'prompt'].includes(route)) throw Error('Unsupported private Kiro route. Nothing was sent.');
  if (typeof token !== 'string' || token.length !== 43 || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw Error('A valid local pairing token is required. Nothing was sent.');
  return fetcher('/api/kiro/' + route, {
    method: body === undefined ? 'GET' : 'POST',
    cache: 'no-store', credentials: 'omit', mode: 'same-origin', redirect: 'error',
    // Reject redirects before a reviewed prompt can leave the paired origin.
    // Checking response.redirected would be too late: the body may already be sent.
    referrerPolicy: 'no-referrer',
    headers: {Authorization: 'Bearer ' + token, ...(body === undefined ? {} : {'Content-Type': 'application/json'})},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
