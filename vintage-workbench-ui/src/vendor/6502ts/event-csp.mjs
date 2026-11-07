// Local CSP-safe replacement for microevent.ts Event's generated dispatchers.
// Derived from microevent.ts 0.2.1; its unchanged source and MIT notice are in
// dependencies/microevent. Snapshot dispatch and callback(payload, context)
// semantics match upstream, without eval or new Function.
export class Event {
  constructor() { this._handlers = []; this._contexts = []; this.hasHandlers = false; this._createDispatcher(); }
  addHandler(handler, context) {
    if (!this.isHandlerAttached(handler, context)) {
      this._handlers.push(handler); this._contexts.push(context); this._createDispatcher();
    }
    return this;
  }
  removeHandler(handler, context) {
    const index = this._getHandlerIndex(handler, context);
    if (index !== -1) { this._handlers.splice(index, 1); this._contexts.splice(index, 1); this._createDispatcher(); }
    return this;
  }
  isHandlerAttached(handler, context) { return this._getHandlerIndex(handler, context) !== -1; }
  _getHandlerIndex(handler, context) { return this._handlers.findIndex((h, i) => h === handler && this._contexts[i] === context); }
  _createDispatcher() {
    const handlers = this._handlers.slice(), contexts = this._contexts.slice();
    this.hasHandlers = handlers.length > 0;
    this.dispatch = handlers.length === 1 && typeof contexts[0] === 'undefined' ? handlers[0] :
      function(payload) { for (let i = 0; i < handlers.length; i++) { const handler = handlers[i]; handler(payload, contexts[i]); } };
  }
}
