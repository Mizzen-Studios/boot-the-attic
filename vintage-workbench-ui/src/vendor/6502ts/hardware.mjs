/* Generated from pinned permissive sources by native/atari2600/build-core.mjs.
Copyright (c) 2014 -- 2020 Christian Speckner and contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

The MIT License (MIT)

Copyright (c) 2016 Christian Speckner <cnspeckn@googlemail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

// A port of an algorithm by Johannes Baagøe <baagoe@baagoe.com>, 2010
// http://baagoe.com/en/RandomMusings/javascript/
// https://github.com/nquinlan/better-random-numbers-for-javascript-mirror
// Original work is under MIT license -

// Copyright (C) 2010 by Johannes Baagøe <baagoe@baagoe.org>
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.




*/
/*
 * The tone generator has been heavily influenced by the code found at
 * http://www.biglist.com/lists/stella/archives/200311/msg00156.html with following licence:
 *
 * sound.c
 * version 0.2
 *
 * Copyright (c) 2003 Adam Wozniak (adam@wozniakconsulting.com)
 * All Rights Reserved
 *
 * Permission granted to freely copy and use for any purpose, provided
 * this copyright header remains intact.
 */
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __decorateClass = (decorators, target, key, kind) => {
  var result = kind > 1 ? void 0 : kind ? __getOwnPropDesc(target, key) : target;
  for (var i = decorators.length - 1, decorator; i >= 0; i--)
    if (decorator = decorators[i])
      result = (kind ? decorator(target, key, result) : decorator(result)) || result;
  if (kind && result) __defProp(target, key, result);
  return result;
};

// src/vendor/6502ts/dependencies/seedrandom/lib/alea.js
var require_alea = __commonJS({
  "src/vendor/6502ts/dependencies/seedrandom/lib/alea.js"(exports, module) {
    (function(global, module2, define2) {
      function Alea(seed) {
        var me = this, mash = Mash();
        me.next = function() {
          var t = 2091639 * me.s0 + me.c * 23283064365386963e-26;
          me.s0 = me.s1;
          me.s1 = me.s2;
          return me.s2 = t - (me.c = t | 0);
        };
        me.c = 1;
        me.s0 = mash(" ");
        me.s1 = mash(" ");
        me.s2 = mash(" ");
        me.s0 -= mash(seed);
        if (me.s0 < 0) {
          me.s0 += 1;
        }
        me.s1 -= mash(seed);
        if (me.s1 < 0) {
          me.s1 += 1;
        }
        me.s2 -= mash(seed);
        if (me.s2 < 0) {
          me.s2 += 1;
        }
        mash = null;
      }
      function copy(f, t) {
        t.c = f.c;
        t.s0 = f.s0;
        t.s1 = f.s1;
        t.s2 = f.s2;
        return t;
      }
      function impl(seed, opts) {
        var xg = new Alea(seed), state = opts && opts.state, prng = xg.next;
        prng.int32 = function() {
          return xg.next() * 4294967296 | 0;
        };
        prng.double = function() {
          return prng() + (prng() * 2097152 | 0) * 11102230246251565e-32;
        };
        prng.quick = prng;
        if (state) {
          if (typeof state == "object") copy(state, xg);
          prng.state = function() {
            return copy(xg, {});
          };
        }
        return prng;
      }
      function Mash() {
        var n = 4022871197;
        var mash = function(data) {
          data = String(data);
          for (var i = 0; i < data.length; i++) {
            n += data.charCodeAt(i);
            var h = 0.02519603282416938 * n;
            n = h >>> 0;
            h -= n;
            h *= n;
            n = h >>> 0;
            h -= n;
            n += h * 4294967296;
          }
          return (n >>> 0) * 23283064365386963e-26;
        };
        return mash;
      }
      if (module2 && module2.exports) {
        module2.exports = impl;
      } else if (define2 && define2.amd) {
        define2(function() {
          return impl;
        });
      } else {
        this.alea = impl;
      }
    })(
      exports,
      typeof module == "object" && module,
      // present in node.js
      typeof define == "function" && define
      // present with an AMD loader
    );
  }
});

// src/vendor/6502ts/event-csp.mjs
var Event = class {
  constructor() {
    this._handlers = [];
    this._contexts = [];
    this.hasHandlers = false;
    this._createDispatcher();
  }
  addHandler(handler, context) {
    if (!this.isHandlerAttached(handler, context)) {
      this._handlers.push(handler);
      this._contexts.push(context);
      this._createDispatcher();
    }
    return this;
  }
  removeHandler(handler, context) {
    const index = this._getHandlerIndex(handler, context);
    if (index !== -1) {
      this._handlers.splice(index, 1);
      this._contexts.splice(index, 1);
      this._createDispatcher();
    }
    return this;
  }
  isHandlerAttached(handler, context) {
    return this._getHandlerIndex(handler, context) !== -1;
  }
  _getHandlerIndex(handler, context) {
    return this._handlers.findIndex((h, i) => h === handler && this._contexts[i] === context);
  }
  _createDispatcher() {
    const handlers = this._handlers.slice(), contexts = this._contexts.slice();
    this.hasHandlers = handlers.length > 0;
    this.dispatch = handlers.length === 1 && typeof contexts[0] === "undefined" ? handlers[0] : function(payload) {
      for (let i = 0; i < handlers.length; i++) {
        const handler = handlers[i];
        handler(payload, contexts[i]);
      }
    };
  }
};

// src/vendor/6502ts/upstream/src/machine/board/BoardInterface.ts
var BoardInterface;
((BoardInterface2) => {
  let TrapReason;
  ((TrapReason2) => {
    TrapReason2[TrapReason2["cpu"] = 0] = "cpu";
    TrapReason2[TrapReason2["bus"] = 1] = "bus";
    TrapReason2[TrapReason2["debug"] = 2] = "debug";
    TrapReason2[TrapReason2["board"] = 3] = "board";
  })(TrapReason = BoardInterface2.TrapReason || (BoardInterface2.TrapReason = {}));
  let ClockMode;
  ((ClockMode2) => {
    ClockMode2[ClockMode2["instruction"] = 0] = "instruction";
    ClockMode2[ClockMode2["lazy"] = 1] = "lazy";
  })(ClockMode = BoardInterface2.ClockMode || (BoardInterface2.ClockMode = {}));
  class TrapPayload {
    constructor(reason, board, message) {
      this.reason = reason;
      this.board = board;
      this.message = message;
    }
  }
  BoardInterface2.TrapPayload = TrapPayload;
})(BoardInterface || (BoardInterface = {}));

// src/vendor/6502ts/upstream/src/machine/cpu/CpuInterface.ts
var CpuInterface;
((CpuInterface2) => {
  let ExecutionState;
  ((ExecutionState2) => {
    ExecutionState2[ExecutionState2["boot"] = 0] = "boot";
    ExecutionState2[ExecutionState2["fetch"] = 1] = "fetch";
    ExecutionState2[ExecutionState2["execute"] = 2] = "execute";
  })(ExecutionState = CpuInterface2.ExecutionState || (CpuInterface2.ExecutionState = {}));
  class State {
    constructor() {
      this.a = 0;
      this.x = 0;
      this.y = 0;
      this.s = 0;
      this.p = 0;
      this.flags = 0;
      this.irq = false;
      this.nmi = false;
    }
  }
  CpuInterface2.State = State;
  let Flags;
  ((Flags2) => {
    Flags2[Flags2["c"] = 1] = "c";
    Flags2[Flags2["z"] = 2] = "z";
    Flags2[Flags2["i"] = 4] = "i";
    Flags2[Flags2["d"] = 8] = "d";
    Flags2[Flags2["b"] = 16] = "b";
    Flags2[Flags2["e"] = 32] = "e";
    Flags2[Flags2["v"] = 64] = "v";
    Flags2[Flags2["n"] = 128] = "n";
  })(Flags = CpuInterface2.Flags || (CpuInterface2.Flags = {}));
})(CpuInterface || (CpuInterface = {}));

// src/vendor/6502ts/upstream/src/machine/stella/Bus.ts
var Bus = class _Bus {
  constructor() {
    this.event = {
      trap: new Event(),
      read: new Event(),
      write: new Event(),
      transition: new Event()
    };
    this._tia = null;
    this._pia = null;
    this._cartridge = null;
    this._lastDataBusValue = 0;
    this._lastAddressBusValue = 0;
    this._latestCheckpoint = null;
  }
  setTia(tia) {
    tia.trap.addHandler(
      (payload) => this.triggerTrap(_Bus.TrapReason.tia, "TIA: " + (payload.message || ""))
    );
    this._tia = tia;
    return this;
  }
  setPia(pia) {
    pia.trap.addHandler(
      (payload) => this.triggerTrap(_Bus.TrapReason.pia, "PIA: " + (payload.message || ""))
    );
    this._pia = pia;
    return this;
  }
  setCartridge(cartridge) {
    cartridge.trap.addHandler(
      (payload) => this.triggerTrap(_Bus.TrapReason.cartridge, "CARTRIDGE: " + (payload.message || ""))
    );
    this._cartridge = cartridge;
    return this;
  }
  readWord(address) {
    return this.read(address) | this.read(address + 1 & 65535) << 8;
  }
  read(address) {
    address &= 8191;
    this.event.transition.dispatch(address);
    this._lastAddressBusValue = address;
    if (address & 4096) {
      this._lastDataBusValue = this._cartridge.read(address);
      this.event.read.dispatch(_Bus.AccessType.cartridge);
    } else if (address & 128) {
      this._lastDataBusValue = this._pia.read(address);
      this.event.read.dispatch(_Bus.AccessType.pia);
    } else {
      this._lastDataBusValue = this._tia.read(address);
      this.event.read.dispatch(_Bus.AccessType.tia);
    }
    return this._lastDataBusValue;
  }
  write(address, value) {
    this._lastDataBusValue = value;
    address &= 8191;
    this.event.transition.dispatch(address);
    this._lastAddressBusValue = address;
    if (address & 4096) {
      this._cartridge.write(address, value);
      this.event.write.dispatch(_Bus.AccessType.cartridge);
    } else if (address & 128) {
      this._pia.write(address, value);
      this.event.write.dispatch(_Bus.AccessType.pia);
    } else {
      this._tia.write(address, value);
      this.event.write.dispatch(_Bus.AccessType.tia);
    }
  }
  peek(address) {
    address &= 8191;
    if (address & 4096) {
      return this._cartridge.peek(address);
    } else if (address & 128) {
      return this._pia.peek(address);
    } else {
      return this._tia.peek(address);
    }
  }
  poke(address, value) {
    address &= 8191;
    if (address & 4096) {
      return this._cartridge.write(address, value);
    } else if (address & 128) {
      return this._pia.write(address, value);
    } else {
      return this._tia.write(address, value);
    }
  }
  getLastDataBusValue() {
    return this._lastDataBusValue;
  }
  setDataBusValue(value) {
    this._lastDataBusValue = value;
  }
  getLastAddresBusValue() {
    return this._lastAddressBusValue;
  }
  /**
   * Capture the last address/data bus values in memory. Returns a frozen opaque
   * handle; only the most recent handle from this instance can be restored.
   */
  captureCheckpoint() {
    const handle = Object.freeze(/* @__PURE__ */ Object.create(null));
    checkpointStates.set(handle, {
      lastDataBusValue: this._lastDataBusValue,
      lastAddressBusValue: this._lastAddressBusValue
    });
    this._latestCheckpoint = handle;
    return handle;
  }
  /**
   * Restore state captured by captureCheckpoint(). Writes the original fields only:
   * no bus read/write, transition event, trap or callback is triggered.
   */
  restoreCheckpoint(handle) {
    const state = handle !== null && typeof handle === "object" ? checkpointStates.get(handle) : void 0;
    if (!state || handle !== this._latestCheckpoint) {
      throw new Error("Bus: invalid or stale checkpoint handle");
    }
    this._lastDataBusValue = state.lastDataBusValue;
    this._lastAddressBusValue = state.lastAddressBusValue;
  }
  triggerTrap(reason, message) {
    if (this.event.trap.hasHandlers) {
      this.event.trap.dispatch(new _Bus.TrapPayload(reason, this, message));
    } else {
      throw new Error(message);
    }
  }
};
var checkpointStates = /* @__PURE__ */ new WeakMap();
((Bus2) => {
  let TrapReason;
  ((TrapReason2) => {
    TrapReason2[TrapReason2["tia"] = 0] = "tia";
    TrapReason2[TrapReason2["pia"] = 1] = "pia";
    TrapReason2[TrapReason2["cartridge"] = 2] = "cartridge";
  })(TrapReason = Bus2.TrapReason || (Bus2.TrapReason = {}));
  let AccessType;
  ((AccessType2) => {
    AccessType2[AccessType2["tia"] = 0] = "tia";
    AccessType2[AccessType2["pia"] = 1] = "pia";
    AccessType2[AccessType2["cartridge"] = 2] = "cartridge";
  })(AccessType = Bus2.AccessType || (Bus2.AccessType = {}));
  class TrapPayload {
    constructor(reason, bus, message) {
      this.reason = reason;
      this.bus = bus;
      this.message = message;
    }
  }
  Bus2.TrapPayload = TrapPayload;
})(Bus || (Bus = {}));

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/StateMachineInterface.ts
var StateMachineInterface;
((StateMachineInterface2) => {
  let CycleType;
  ((CycleType2) => {
    CycleType2[CycleType2["read"] = 0] = "read";
    CycleType2[CycleType2["write"] = 1] = "write";
  })(CycleType = StateMachineInterface2.CycleType || (StateMachineInterface2.CycleType = {}));
})(StateMachineInterface || (StateMachineInterface = {}));
var StateMachineInterface_default = StateMachineInterface;

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/ResultImpl.ts
var ResultImpl = class {
  constructor() {
    this.cycleType = StateMachineInterface_default.CycleType.read;
    this.address = 0;
    this.value = 0;
    this.pollInterrupts = false;
    this.nextStep = null;
  }
  read(nextStep, address) {
    this.cycleType = StateMachineInterface_default.CycleType.read;
    this.address = address;
    this.nextStep = nextStep;
    return this;
  }
  write(nextStep, address, value) {
    this.cycleType = StateMachineInterface_default.CycleType.write;
    this.address = address;
    this.value = value;
    this.nextStep = nextStep;
    return this;
  }
  poll(poll) {
    this.pollInterrupts = poll;
    return this;
  }
};
var ResultImpl_default = ResultImpl;

// src/vendor/6502ts/upstream/src/tools/decorators.ts
var immutables = /* @__PURE__ */ Symbol("immutable properties");
function freezeImmutables(target) {
  const immutableProperties = target[immutables];
  if (!immutableProperties) {
    return;
  }
  for (const prop of immutableProperties) {
    Object.defineProperty(target, prop, { writable: false, configurable: false });
  }
}
function Immutable(target, prop) {
  if (!target[immutables]) {
    Object.defineProperty(target, immutables, { value: [], writable: false, enumerable: false });
  }
  target[immutables].push(prop);
}

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/vector/boot.ts
var Boot = class {
  constructor(state) {
    this.reset = () => this._result.read(this._pre1Step, 255);
    this._pre1Step = () => this._result.read(this._pre2Step, 255);
    this._pre2Step = () => this._result.read(this._stack1Step, 256);
    this._stack1Step = () => this._result.read(this._stack2Step, 511);
    this._stack2Step = () => {
      this._state.s = 253;
      return this._result.read(this._stack3Step, 510);
    };
    this._stack3Step = () => this._result.read(this._readTargetLoStep, 65532);
    this._readTargetLoStep = (operand) => {
      this._targetAddress = operand;
      return this._result.read(this._readTargetHiStep, 65533);
    };
    this._readTargetHiStep = (operand) => {
      this._targetAddress |= operand << 8;
      this._state.p = this._targetAddress;
      return null;
    };
    this._targetAddress = 0;
    this._result = new ResultImpl_default();
    this._state = state;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Boot.prototype, "reset", 2);
__decorateClass([
  Immutable
], Boot.prototype, "_pre1Step", 2);
__decorateClass([
  Immutable
], Boot.prototype, "_pre2Step", 2);
__decorateClass([
  Immutable
], Boot.prototype, "_stack1Step", 2);
__decorateClass([
  Immutable
], Boot.prototype, "_stack2Step", 2);
__decorateClass([
  Immutable
], Boot.prototype, "_stack3Step", 2);
__decorateClass([
  Immutable
], Boot.prototype, "_readTargetLoStep", 2);
__decorateClass([
  Immutable
], Boot.prototype, "_readTargetHiStep", 2);
__decorateClass([
  Immutable
], Boot.prototype, "_result", 2);
__decorateClass([
  Immutable
], Boot.prototype, "_state", 2);
var boot = (state) => new Boot(state);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/vector/interrupt.ts
var Interrupt = class {
  constructor(state, defaultVector, isBrk) {
    this.reset = () => this._result.read(this._dummyRead, this._state.p);
    this._dummyRead = () => {
      if (this._isBrk) {
        this._state.p = this._state.p + 1 & 65535;
      }
      return this._result.write(this._pushPch, 256 + this._state.s, this._state.p >>> 8);
    };
    this._pushPch = () => {
      this._state.s = this._state.s - 1 & 255;
      return this._result.write(this._pushPcl, 256 + this._state.s, this._state.p & 255).poll(true);
    };
    this._pushPcl = () => {
      this._state.s = this._state.s - 1 & 255;
      this._vector = this._state.nmi ? 65530 : this._defaultVector;
      return this._result.write(
        this._pushFlags,
        256 + this._state.s,
        this._isBrk ? this._state.flags | CpuInterface.Flags.b : this._state.flags & ~CpuInterface.Flags.b
      );
    };
    this._pushFlags = () => {
      this._state.s = this._state.s - 1 & 255;
      return this._result.read(this._fetchPcl, this._vector);
    };
    this._fetchPcl = (value) => {
      this._state.flags |= CpuInterface.Flags.i;
      this._state.p = value;
      return this._result.read(this._fetchPch, ++this._vector);
    };
    this._fetchPch = (value) => {
      this._state.p = this._state.p | value << 8;
      this._state.nmi = this._state.irq = false;
      return null;
    };
    this._vector = 0;
    this._result = new ResultImpl_default();
    this._state = state;
    this._defaultVector = defaultVector;
    this._isBrk = isBrk;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Interrupt.prototype, "reset", 2);
__decorateClass([
  Immutable
], Interrupt.prototype, "_dummyRead", 2);
__decorateClass([
  Immutable
], Interrupt.prototype, "_pushPch", 2);
__decorateClass([
  Immutable
], Interrupt.prototype, "_pushPcl", 2);
__decorateClass([
  Immutable
], Interrupt.prototype, "_pushFlags", 2);
__decorateClass([
  Immutable
], Interrupt.prototype, "_fetchPcl", 2);
__decorateClass([
  Immutable
], Interrupt.prototype, "_fetchPch", 2);
__decorateClass([
  Immutable
], Interrupt.prototype, "_result", 2);
__decorateClass([
  Immutable
], Interrupt.prototype, "_state", 2);
__decorateClass([
  Immutable
], Interrupt.prototype, "_defaultVector", 2);
__decorateClass([
  Immutable
], Interrupt.prototype, "_isBrk", 2);
var brk = (state) => new Interrupt(state, 65534, true);
var irq = (state) => new Interrupt(state, 65534, false);
var nmi = (state) => new Interrupt(state, 65530, false);

// src/vendor/6502ts/upstream/src/machine/cpu/Instruction.ts
var Instruction = class _Instruction {
  constructor(operation, addressingMode, effectiveAddressingMode = addressingMode) {
    this.operation = operation;
    this.addressingMode = addressingMode;
    this.effectiveAddressingMode = effectiveAddressingMode;
  }
  getSize() {
    switch (this.effectiveAddressingMode) {
      case _Instruction.AddressingMode.immediate:
      case _Instruction.AddressingMode.zeroPage:
      case _Instruction.AddressingMode.zeroPageX:
      case _Instruction.AddressingMode.zeroPageY:
      case _Instruction.AddressingMode.indexedIndirectX:
      case _Instruction.AddressingMode.indirectIndexedY:
      case _Instruction.AddressingMode.relative:
        return 2;
      case _Instruction.AddressingMode.absolute:
      case _Instruction.AddressingMode.absoluteX:
      case _Instruction.AddressingMode.absoluteY:
      case _Instruction.AddressingMode.indirect:
        return 3;
      default:
        return 1;
    }
  }
};
((Instruction2) => {
  let Operation;
  ((Operation2) => {
    Operation2[Operation2["adc"] = 0] = "adc";
    Operation2[Operation2["and"] = 1] = "and";
    Operation2[Operation2["asl"] = 2] = "asl";
    Operation2[Operation2["bcc"] = 3] = "bcc";
    Operation2[Operation2["bcs"] = 4] = "bcs";
    Operation2[Operation2["beq"] = 5] = "beq";
    Operation2[Operation2["bit"] = 6] = "bit";
    Operation2[Operation2["bmi"] = 7] = "bmi";
    Operation2[Operation2["bne"] = 8] = "bne";
    Operation2[Operation2["bpl"] = 9] = "bpl";
    Operation2[Operation2["brk"] = 10] = "brk";
    Operation2[Operation2["bvc"] = 11] = "bvc";
    Operation2[Operation2["bvs"] = 12] = "bvs";
    Operation2[Operation2["clc"] = 13] = "clc";
    Operation2[Operation2["cld"] = 14] = "cld";
    Operation2[Operation2["cli"] = 15] = "cli";
    Operation2[Operation2["clv"] = 16] = "clv";
    Operation2[Operation2["cmp"] = 17] = "cmp";
    Operation2[Operation2["cpx"] = 18] = "cpx";
    Operation2[Operation2["cpy"] = 19] = "cpy";
    Operation2[Operation2["dec"] = 20] = "dec";
    Operation2[Operation2["dex"] = 21] = "dex";
    Operation2[Operation2["dey"] = 22] = "dey";
    Operation2[Operation2["eor"] = 23] = "eor";
    Operation2[Operation2["inc"] = 24] = "inc";
    Operation2[Operation2["inx"] = 25] = "inx";
    Operation2[Operation2["iny"] = 26] = "iny";
    Operation2[Operation2["jmp"] = 27] = "jmp";
    Operation2[Operation2["jsr"] = 28] = "jsr";
    Operation2[Operation2["lda"] = 29] = "lda";
    Operation2[Operation2["ldx"] = 30] = "ldx";
    Operation2[Operation2["ldy"] = 31] = "ldy";
    Operation2[Operation2["lsr"] = 32] = "lsr";
    Operation2[Operation2["nop"] = 33] = "nop";
    Operation2[Operation2["ora"] = 34] = "ora";
    Operation2[Operation2["pha"] = 35] = "pha";
    Operation2[Operation2["php"] = 36] = "php";
    Operation2[Operation2["pla"] = 37] = "pla";
    Operation2[Operation2["plp"] = 38] = "plp";
    Operation2[Operation2["rol"] = 39] = "rol";
    Operation2[Operation2["ror"] = 40] = "ror";
    Operation2[Operation2["rti"] = 41] = "rti";
    Operation2[Operation2["rts"] = 42] = "rts";
    Operation2[Operation2["sbc"] = 43] = "sbc";
    Operation2[Operation2["sec"] = 44] = "sec";
    Operation2[Operation2["sed"] = 45] = "sed";
    Operation2[Operation2["sei"] = 46] = "sei";
    Operation2[Operation2["sta"] = 47] = "sta";
    Operation2[Operation2["stx"] = 48] = "stx";
    Operation2[Operation2["sty"] = 49] = "sty";
    Operation2[Operation2["tax"] = 50] = "tax";
    Operation2[Operation2["tay"] = 51] = "tay";
    Operation2[Operation2["tsx"] = 52] = "tsx";
    Operation2[Operation2["txa"] = 53] = "txa";
    Operation2[Operation2["txs"] = 54] = "txs";
    Operation2[Operation2["tya"] = 55] = "tya";
    Operation2[Operation2["dop"] = 56] = "dop";
    Operation2[Operation2["top"] = 57] = "top";
    Operation2[Operation2["alr"] = 58] = "alr";
    Operation2[Operation2["axs"] = 59] = "axs";
    Operation2[Operation2["dcp"] = 60] = "dcp";
    Operation2[Operation2["lax"] = 61] = "lax";
    Operation2[Operation2["arr"] = 62] = "arr";
    Operation2[Operation2["slo"] = 63] = "slo";
    Operation2[Operation2["aax"] = 64] = "aax";
    Operation2[Operation2["lar"] = 65] = "lar";
    Operation2[Operation2["isc"] = 66] = "isc";
    Operation2[Operation2["aac"] = 67] = "aac";
    Operation2[Operation2["atx"] = 68] = "atx";
    Operation2[Operation2["rra"] = 69] = "rra";
    Operation2[Operation2["rla"] = 70] = "rla";
    Operation2[Operation2["invalid"] = 71] = "invalid";
  })(Operation = Instruction2.Operation || (Instruction2.Operation = {}));
  let OperationMap;
  ((OperationMap2) => {
    OperationMap2[OperationMap2["adc"] = 0] = "adc";
    OperationMap2[OperationMap2["and"] = 1] = "and";
    OperationMap2[OperationMap2["asl"] = 2] = "asl";
    OperationMap2[OperationMap2["bcc"] = 3] = "bcc";
    OperationMap2[OperationMap2["bcs"] = 4] = "bcs";
    OperationMap2[OperationMap2["beq"] = 5] = "beq";
    OperationMap2[OperationMap2["bit"] = 6] = "bit";
    OperationMap2[OperationMap2["bmi"] = 7] = "bmi";
    OperationMap2[OperationMap2["bne"] = 8] = "bne";
    OperationMap2[OperationMap2["bpl"] = 9] = "bpl";
    OperationMap2[OperationMap2["brk"] = 10] = "brk";
    OperationMap2[OperationMap2["bvc"] = 11] = "bvc";
    OperationMap2[OperationMap2["bvs"] = 12] = "bvs";
    OperationMap2[OperationMap2["clc"] = 13] = "clc";
    OperationMap2[OperationMap2["cld"] = 14] = "cld";
    OperationMap2[OperationMap2["cli"] = 15] = "cli";
    OperationMap2[OperationMap2["clv"] = 16] = "clv";
    OperationMap2[OperationMap2["cmp"] = 17] = "cmp";
    OperationMap2[OperationMap2["cpx"] = 18] = "cpx";
    OperationMap2[OperationMap2["cpy"] = 19] = "cpy";
    OperationMap2[OperationMap2["dec"] = 20] = "dec";
    OperationMap2[OperationMap2["dex"] = 21] = "dex";
    OperationMap2[OperationMap2["dey"] = 22] = "dey";
    OperationMap2[OperationMap2["eor"] = 23] = "eor";
    OperationMap2[OperationMap2["inc"] = 24] = "inc";
    OperationMap2[OperationMap2["inx"] = 25] = "inx";
    OperationMap2[OperationMap2["iny"] = 26] = "iny";
    OperationMap2[OperationMap2["jmp"] = 27] = "jmp";
    OperationMap2[OperationMap2["jsr"] = 28] = "jsr";
    OperationMap2[OperationMap2["lda"] = 29] = "lda";
    OperationMap2[OperationMap2["ldx"] = 30] = "ldx";
    OperationMap2[OperationMap2["ldy"] = 31] = "ldy";
    OperationMap2[OperationMap2["lsr"] = 32] = "lsr";
    OperationMap2[OperationMap2["nop"] = 33] = "nop";
    OperationMap2[OperationMap2["ora"] = 34] = "ora";
    OperationMap2[OperationMap2["pha"] = 35] = "pha";
    OperationMap2[OperationMap2["php"] = 36] = "php";
    OperationMap2[OperationMap2["pla"] = 37] = "pla";
    OperationMap2[OperationMap2["plp"] = 38] = "plp";
    OperationMap2[OperationMap2["rol"] = 39] = "rol";
    OperationMap2[OperationMap2["ror"] = 40] = "ror";
    OperationMap2[OperationMap2["rti"] = 41] = "rti";
    OperationMap2[OperationMap2["rts"] = 42] = "rts";
    OperationMap2[OperationMap2["sbc"] = 43] = "sbc";
    OperationMap2[OperationMap2["sec"] = 44] = "sec";
    OperationMap2[OperationMap2["sed"] = 45] = "sed";
    OperationMap2[OperationMap2["sei"] = 46] = "sei";
    OperationMap2[OperationMap2["sta"] = 47] = "sta";
    OperationMap2[OperationMap2["stx"] = 48] = "stx";
    OperationMap2[OperationMap2["sty"] = 49] = "sty";
    OperationMap2[OperationMap2["tax"] = 50] = "tax";
    OperationMap2[OperationMap2["tay"] = 51] = "tay";
    OperationMap2[OperationMap2["tsx"] = 52] = "tsx";
    OperationMap2[OperationMap2["txa"] = 53] = "txa";
    OperationMap2[OperationMap2["txs"] = 54] = "txs";
    OperationMap2[OperationMap2["tya"] = 55] = "tya";
    OperationMap2[OperationMap2["dop"] = 56] = "dop";
    OperationMap2[OperationMap2["top"] = 57] = "top";
    OperationMap2[OperationMap2["alr"] = 58] = "alr";
    OperationMap2[OperationMap2["axs"] = 59] = "axs";
    OperationMap2[OperationMap2["dcp"] = 60] = "dcp";
    OperationMap2[OperationMap2["lax"] = 61] = "lax";
    OperationMap2[OperationMap2["arr"] = 62] = "arr";
    OperationMap2[OperationMap2["slo"] = 63] = "slo";
    OperationMap2[OperationMap2["aax"] = 64] = "aax";
    OperationMap2[OperationMap2["lar"] = 65] = "lar";
    OperationMap2[OperationMap2["isc"] = 66] = "isc";
    OperationMap2[OperationMap2["aac"] = 67] = "aac";
    OperationMap2[OperationMap2["atx"] = 68] = "atx";
    OperationMap2[OperationMap2["rra"] = 69] = "rra";
    OperationMap2[OperationMap2["rla"] = 70] = "rla";
    OperationMap2[OperationMap2["invalid"] = 71] = "invalid";
  })(OperationMap = Instruction2.OperationMap || (Instruction2.OperationMap = {}));
  let AddressingMode;
  ((AddressingMode2) => {
    AddressingMode2[AddressingMode2["implied"] = 0] = "implied";
    AddressingMode2[AddressingMode2["immediate"] = 1] = "immediate";
    AddressingMode2[AddressingMode2["zeroPage"] = 2] = "zeroPage";
    AddressingMode2[AddressingMode2["absolute"] = 3] = "absolute";
    AddressingMode2[AddressingMode2["indirect"] = 4] = "indirect";
    AddressingMode2[AddressingMode2["relative"] = 5] = "relative";
    AddressingMode2[AddressingMode2["zeroPageX"] = 6] = "zeroPageX";
    AddressingMode2[AddressingMode2["absoluteX"] = 7] = "absoluteX";
    AddressingMode2[AddressingMode2["indexedIndirectX"] = 8] = "indexedIndirectX";
    AddressingMode2[AddressingMode2["zeroPageY"] = 9] = "zeroPageY";
    AddressingMode2[AddressingMode2["absoluteY"] = 10] = "absoluteY";
    AddressingMode2[AddressingMode2["indirectIndexedY"] = 11] = "indirectIndexedY";
    AddressingMode2[AddressingMode2["invalid"] = 12] = "invalid";
  })(AddressingMode = Instruction2.AddressingMode || (Instruction2.AddressingMode = {}));
  Instruction2.opcodes = new Array(256);
})(Instruction || (Instruction = {}));
((Instruction2) => {
  let __init3;
  ((__init4) => {
    for (let i = 0; i < 256; i++) {
      Instruction2.opcodes[i] = new Instruction2(71 /* invalid */, 12 /* invalid */);
    }
    let operation, addressingMode, opcode;
    for (let i = 0; i < 8; i++) {
      switch (i) {
        case 0:
          operation = 34 /* ora */;
          break;
        case 1:
          operation = 1 /* and */;
          break;
        case 2:
          operation = 23 /* eor */;
          break;
        case 3:
          operation = 0 /* adc */;
          break;
        case 4:
          operation = 47 /* sta */;
          break;
        case 5:
          operation = 29 /* lda */;
          break;
        case 6:
          operation = 17 /* cmp */;
          break;
        case 7:
          operation = 43 /* sbc */;
          break;
      }
      for (let j = 0; j < 8; j++) {
        switch (j) {
          case 0:
            addressingMode = 8 /* indexedIndirectX */;
            break;
          case 1:
            addressingMode = 2 /* zeroPage */;
            break;
          case 2:
            addressingMode = 1 /* immediate */;
            break;
          case 3:
            addressingMode = 3 /* absolute */;
            break;
          case 4:
            addressingMode = 11 /* indirectIndexedY */;
            break;
          case 5:
            addressingMode = 6 /* zeroPageX */;
            break;
          case 6:
            addressingMode = 10 /* absoluteY */;
            break;
          case 7:
            addressingMode = 7 /* absoluteX */;
            break;
        }
        if (operation === 47 /* sta */ && addressingMode === 1 /* immediate */) {
          addressingMode = 12 /* invalid */;
        }
        if (operation !== 71 /* invalid */ && addressingMode !== 12 /* invalid */) {
          opcode = i << 5 | j << 2 | 1;
          Instruction2.opcodes[opcode] = new Instruction2(operation, addressingMode);
        }
      }
    }
    function set(_opcode, _operation, _addressingMode, _effectiveAdressingMode) {
      if (Instruction2.opcodes[_opcode].operation !== 71 /* invalid */) {
        throw new Error("entry for opcode " + _opcode + " already exists");
      }
      Instruction2.opcodes[_opcode] = new Instruction2(_operation, _addressingMode, _effectiveAdressingMode);
    }
    set(6, 2 /* asl */, 2 /* zeroPage */);
    set(10, 2 /* asl */, 0 /* implied */);
    set(14, 2 /* asl */, 3 /* absolute */);
    set(22, 2 /* asl */, 6 /* zeroPageX */);
    set(30, 2 /* asl */, 7 /* absoluteX */);
    set(38, 39 /* rol */, 2 /* zeroPage */);
    set(42, 39 /* rol */, 0 /* implied */);
    set(46, 39 /* rol */, 3 /* absolute */);
    set(54, 39 /* rol */, 6 /* zeroPageX */);
    set(62, 39 /* rol */, 7 /* absoluteX */);
    set(70, 32 /* lsr */, 2 /* zeroPage */);
    set(74, 32 /* lsr */, 0 /* implied */);
    set(78, 32 /* lsr */, 3 /* absolute */);
    set(86, 32 /* lsr */, 6 /* zeroPageX */);
    set(94, 32 /* lsr */, 7 /* absoluteX */);
    set(102, 40 /* ror */, 2 /* zeroPage */);
    set(106, 40 /* ror */, 0 /* implied */);
    set(110, 40 /* ror */, 3 /* absolute */);
    set(118, 40 /* ror */, 6 /* zeroPageX */);
    set(126, 40 /* ror */, 7 /* absoluteX */);
    set(134, 48 /* stx */, 2 /* zeroPage */);
    set(142, 48 /* stx */, 3 /* absolute */);
    set(150, 48 /* stx */, 9 /* zeroPageY */);
    set(162, 30 /* ldx */, 1 /* immediate */);
    set(166, 30 /* ldx */, 2 /* zeroPage */);
    set(174, 30 /* ldx */, 3 /* absolute */);
    set(182, 30 /* ldx */, 9 /* zeroPageY */);
    set(190, 30 /* ldx */, 10 /* absoluteY */);
    set(198, 20 /* dec */, 2 /* zeroPage */);
    set(206, 20 /* dec */, 3 /* absolute */);
    set(214, 20 /* dec */, 6 /* zeroPageX */);
    set(222, 20 /* dec */, 7 /* absoluteX */);
    set(230, 24 /* inc */, 2 /* zeroPage */);
    set(238, 24 /* inc */, 3 /* absolute */);
    set(246, 24 /* inc */, 6 /* zeroPageX */);
    set(254, 24 /* inc */, 7 /* absoluteX */);
    set(36, 6 /* bit */, 2 /* zeroPage */);
    set(44, 6 /* bit */, 3 /* absolute */);
    set(76, 27 /* jmp */, 3 /* absolute */);
    set(108, 27 /* jmp */, 4 /* indirect */);
    set(132, 49 /* sty */, 2 /* zeroPage */);
    set(140, 49 /* sty */, 3 /* absolute */);
    set(148, 49 /* sty */, 6 /* zeroPageX */);
    set(160, 31 /* ldy */, 1 /* immediate */);
    set(164, 31 /* ldy */, 2 /* zeroPage */);
    set(172, 31 /* ldy */, 3 /* absolute */);
    set(180, 31 /* ldy */, 6 /* zeroPageX */);
    set(188, 31 /* ldy */, 7 /* absoluteX */);
    set(192, 19 /* cpy */, 1 /* immediate */);
    set(196, 19 /* cpy */, 2 /* zeroPage */);
    set(204, 19 /* cpy */, 3 /* absolute */);
    set(224, 18 /* cpx */, 1 /* immediate */);
    set(228, 18 /* cpx */, 2 /* zeroPage */);
    set(236, 18 /* cpx */, 3 /* absolute */);
    set(16, 9 /* bpl */, 5 /* relative */);
    set(48, 7 /* bmi */, 5 /* relative */);
    set(80, 11 /* bvc */, 5 /* relative */);
    set(112, 12 /* bvs */, 5 /* relative */);
    set(144, 3 /* bcc */, 5 /* relative */);
    set(176, 4 /* bcs */, 5 /* relative */);
    set(208, 8 /* bne */, 5 /* relative */);
    set(240, 5 /* beq */, 5 /* relative */);
    set(0, 10 /* brk */, 0 /* implied */);
    set(32, 28 /* jsr */, 0 /* implied */, 3 /* absolute */);
    set(64, 41 /* rti */, 0 /* implied */);
    set(96, 42 /* rts */, 0 /* implied */);
    set(8, 36 /* php */, 0 /* implied */);
    set(40, 38 /* plp */, 0 /* implied */);
    set(72, 35 /* pha */, 0 /* implied */);
    set(104, 37 /* pla */, 0 /* implied */);
    set(136, 22 /* dey */, 0 /* implied */);
    set(168, 51 /* tay */, 0 /* implied */);
    set(200, 26 /* iny */, 0 /* implied */);
    set(232, 25 /* inx */, 0 /* implied */);
    set(24, 13 /* clc */, 0 /* implied */);
    set(56, 44 /* sec */, 0 /* implied */);
    set(88, 15 /* cli */, 0 /* implied */);
    set(120, 46 /* sei */, 0 /* implied */);
    set(152, 55 /* tya */, 0 /* implied */);
    set(184, 16 /* clv */, 0 /* implied */);
    set(216, 14 /* cld */, 0 /* implied */);
    set(248, 45 /* sed */, 0 /* implied */);
    set(138, 53 /* txa */, 0 /* implied */);
    set(154, 54 /* txs */, 0 /* implied */);
    set(170, 50 /* tax */, 0 /* implied */);
    set(186, 52 /* tsx */, 0 /* implied */);
    set(202, 21 /* dex */, 0 /* implied */);
    set(234, 33 /* nop */, 0 /* implied */);
    set(26, 33 /* nop */, 0 /* implied */);
    set(58, 33 /* nop */, 0 /* implied */);
    set(90, 33 /* nop */, 0 /* implied */);
    set(122, 33 /* nop */, 0 /* implied */);
    set(218, 33 /* nop */, 0 /* implied */);
    set(250, 33 /* nop */, 0 /* implied */);
    set(4, 56 /* dop */, 2 /* zeroPage */);
    set(20, 56 /* dop */, 6 /* zeroPageX */);
    set(52, 56 /* dop */, 6 /* zeroPageX */);
    set(68, 56 /* dop */, 2 /* zeroPage */);
    set(84, 56 /* dop */, 6 /* zeroPageX */);
    set(100, 56 /* dop */, 2 /* zeroPage */);
    set(116, 56 /* dop */, 6 /* zeroPageX */);
    set(128, 56 /* dop */, 1 /* immediate */);
    set(130, 56 /* dop */, 1 /* immediate */);
    set(137, 56 /* dop */, 1 /* immediate */);
    set(194, 56 /* dop */, 1 /* immediate */);
    set(212, 56 /* dop */, 6 /* zeroPageX */);
    set(226, 56 /* dop */, 1 /* immediate */);
    set(244, 56 /* dop */, 6 /* zeroPageX */);
    set(12, 57 /* top */, 3 /* absolute */);
    set(28, 57 /* top */, 7 /* absoluteX */);
    set(60, 57 /* top */, 7 /* absoluteX */);
    set(92, 57 /* top */, 7 /* absoluteX */);
    set(124, 57 /* top */, 7 /* absoluteX */);
    set(220, 57 /* top */, 7 /* absoluteX */);
    set(252, 57 /* top */, 7 /* absoluteX */);
    set(235, 43 /* sbc */, 1 /* immediate */);
    set(75, 58 /* alr */, 1 /* immediate */);
    set(203, 59 /* axs */, 1 /* immediate */);
    set(199, 60 /* dcp */, 2 /* zeroPage */);
    set(215, 60 /* dcp */, 6 /* zeroPageX */);
    set(207, 60 /* dcp */, 3 /* absolute */);
    set(223, 60 /* dcp */, 7 /* absoluteX */);
    set(219, 60 /* dcp */, 10 /* absoluteY */);
    set(195, 60 /* dcp */, 8 /* indexedIndirectX */);
    set(211, 60 /* dcp */, 11 /* indirectIndexedY */);
    set(167, 61 /* lax */, 2 /* zeroPage */);
    set(183, 61 /* lax */, 9 /* zeroPageY */);
    set(175, 61 /* lax */, 3 /* absolute */);
    set(191, 61 /* lax */, 10 /* absoluteY */);
    set(163, 61 /* lax */, 8 /* indexedIndirectX */);
    set(179, 61 /* lax */, 11 /* indirectIndexedY */);
    set(107, 62 /* arr */, 1 /* immediate */);
    set(7, 63 /* slo */, 2 /* zeroPage */);
    set(23, 63 /* slo */, 6 /* zeroPageX */);
    set(15, 63 /* slo */, 3 /* absolute */);
    set(31, 63 /* slo */, 7 /* absoluteX */);
    set(27, 63 /* slo */, 10 /* absoluteY */);
    set(3, 63 /* slo */, 8 /* indexedIndirectX */);
    set(19, 63 /* slo */, 11 /* indirectIndexedY */);
    set(135, 64 /* aax */, 2 /* zeroPage */);
    set(151, 64 /* aax */, 9 /* zeroPageY */);
    set(131, 64 /* aax */, 8 /* indexedIndirectX */);
    set(143, 64 /* aax */, 3 /* absolute */);
    set(187, 65 /* lar */, 10 /* absoluteY */);
    set(231, 66 /* isc */, 2 /* zeroPage */);
    set(247, 66 /* isc */, 6 /* zeroPageX */);
    set(239, 66 /* isc */, 3 /* absolute */);
    set(255, 66 /* isc */, 7 /* absoluteX */);
    set(251, 66 /* isc */, 10 /* absoluteY */);
    set(227, 66 /* isc */, 8 /* indexedIndirectX */);
    set(243, 66 /* isc */, 11 /* indirectIndexedY */);
    set(11, 67 /* aac */, 1 /* immediate */);
    set(43, 67 /* aac */, 1 /* immediate */);
    set(171, 68 /* atx */, 1 /* immediate */);
    set(103, 69 /* rra */, 2 /* zeroPage */);
    set(119, 69 /* rra */, 6 /* zeroPageX */);
    set(111, 69 /* rra */, 3 /* absolute */);
    set(127, 69 /* rra */, 7 /* absoluteX */);
    set(123, 69 /* rra */, 10 /* absoluteY */);
    set(99, 69 /* rra */, 8 /* indexedIndirectX */);
    set(115, 69 /* rra */, 11 /* indirectIndexedY */);
    set(39, 70 /* rla */, 2 /* zeroPage */);
    set(55, 70 /* rla */, 6 /* zeroPageX */);
    set(47, 70 /* rla */, 3 /* absolute */);
    set(63, 70 /* rla */, 7 /* absoluteX */);
    set(59, 70 /* rla */, 10 /* absoluteY */);
    set(35, 70 /* rla */, 8 /* indexedIndirectX */);
    set(51, 70 /* rla */, 11 /* indirectIndexedY */);
  })(__init3 = Instruction2.__init || (Instruction2.__init = {}));
})(Instruction || (Instruction = {}));

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/addressing/absolute.ts
var Absolute = class {
  constructor(state, next = () => null) {
    this.reset = () => this._result.read(this._fetchLo, this._state.p);
    this._fetchLo = (value) => {
      this._operand = value;
      this._state.p = this._state.p + 1 & 65535;
      return this._result.read(this._fetchHi, this._state.p);
    };
    this._fetchHi = (value) => {
      this._operand |= value << 8;
      this._state.p = this._state.p + 1 & 65535;
      return this._next(this._operand, this._state);
    };
    this._operand = 0;
    this._result = new ResultImpl_default();
    this._state = state;
    this._next = next;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Absolute.prototype, "reset", 2);
__decorateClass([
  Immutable
], Absolute.prototype, "_fetchLo", 2);
__decorateClass([
  Immutable
], Absolute.prototype, "_fetchHi", 2);
__decorateClass([
  Immutable
], Absolute.prototype, "_result", 2);
__decorateClass([
  Immutable
], Absolute.prototype, "_state", 2);
__decorateClass([
  Immutable
], Absolute.prototype, "_next", 2);
var absolute = (state, next) => new Absolute(state, next);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/addressing/absoluteIndexed.ts
var _AbsoluteIndexed = class _AbsoluteIndexed {
  constructor(state, indexExtractor, next = () => null, writeOp = false) {
    this.reset = () => this._result.read(this._fetchLo, this._state.p);
    this._fetchLo = (value) => {
      this._operand = value;
      this._state.p = this._state.p + 1 & 65535;
      return this._result.read(this._fetchHi, this._state.p);
    };
    this._fetchHi = (value) => {
      this._operand |= value << 8;
      this._state.p = this._state.p + 1 & 65535;
      const index = this._indexExtractor(this._state);
      this._carry = (this._operand & 255) + index > 255;
      this._operand = this._operand & 65280 | this._operand + index & 255;
      return this._carry || this._writeOp ? this._result.read(this._dereferenceAndCarry, this._operand) : this._next(this._operand, this._state);
    };
    this._dereferenceAndCarry = (value) => {
      if (this._carry) {
        this._operand = this._operand + 256 & 65535;
      }
      return this._next(this._operand, this._state);
    };
    this._operand = 0;
    this._carry = false;
    this._result = new ResultImpl_default();
    this._state = state;
    this._indexExtractor = indexExtractor;
    this._next = next;
    this._writeOp = writeOp;
    freezeImmutables(this);
  }
  static absoluteX(state, next, writeOp) {
    return new _AbsoluteIndexed(state, (s) => s.x, next, writeOp);
  }
  static absoluteY(state, next, writeOp) {
    return new _AbsoluteIndexed(state, (s) => s.y, next, writeOp);
  }
};
__decorateClass([
  Immutable
], _AbsoluteIndexed.prototype, "reset", 2);
__decorateClass([
  Immutable
], _AbsoluteIndexed.prototype, "_fetchLo", 2);
__decorateClass([
  Immutable
], _AbsoluteIndexed.prototype, "_fetchHi", 2);
__decorateClass([
  Immutable
], _AbsoluteIndexed.prototype, "_dereferenceAndCarry", 2);
__decorateClass([
  Immutable
], _AbsoluteIndexed.prototype, "_result", 2);
__decorateClass([
  Immutable
], _AbsoluteIndexed.prototype, "_state", 2);
__decorateClass([
  Immutable
], _AbsoluteIndexed.prototype, "_indexExtractor", 2);
__decorateClass([
  Immutable
], _AbsoluteIndexed.prototype, "_next", 2);
__decorateClass([
  Immutable
], _AbsoluteIndexed.prototype, "_writeOp", 2);
__decorateClass([
  Immutable
], _AbsoluteIndexed, "absoluteX", 1);
__decorateClass([
  Immutable
], _AbsoluteIndexed, "absoluteY", 1);
var AbsoluteIndexed = _AbsoluteIndexed;
var absoluteX = (state, next, writeOp) => AbsoluteIndexed.absoluteX(state, next, writeOp);
var absoluteY = (state, next, writeOp) => AbsoluteIndexed.absoluteY(state, next, writeOp);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/addressing/dereference.ts
var Dereference = class {
  constructor(state, next = () => null) {
    this.reset = (operand) => this._result.read(this._dereference, operand);
    this._dereference = (value) => this._next(value, this._state);
    this._result = new ResultImpl_default();
    this._next = next;
    this._state = state;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Dereference.prototype, "reset", 2);
__decorateClass([
  Immutable
], Dereference.prototype, "_dereference", 2);
__decorateClass([
  Immutable
], Dereference.prototype, "_result", 2);
__decorateClass([
  Immutable
], Dereference.prototype, "_state", 2);
__decorateClass([
  Immutable
], Dereference.prototype, "_next", 2);
var dereference = (state, next) => new Dereference(state, next);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/addressing/immediate.ts
var Immediate = class {
  constructor(state, next = () => null) {
    this.reset = () => this._result.read(this._fetchOperand, this._state.p);
    this._fetchOperand = (value) => {
      this._operand = value;
      this._state.p = this._state.p + 1 & 65535;
      return this._next(this._operand, this._state);
    };
    this._operand = 0;
    this._result = new ResultImpl_default();
    this._state = state;
    this._next = next;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Immediate.prototype, "reset", 2);
__decorateClass([
  Immutable
], Immediate.prototype, "_fetchOperand", 2);
__decorateClass([
  Immutable
], Immediate.prototype, "_result", 2);
__decorateClass([
  Immutable
], Immediate.prototype, "_state", 2);
__decorateClass([
  Immutable
], Immediate.prototype, "_next", 2);
var immediate = (state, next) => new Immediate(state, next);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/addressing/indexedIndirectX.ts
var IndexedIndirectX = class {
  constructor(state, next = () => null) {
    this.reset = () => this._result.read(this._fetchAddress, this._state.p);
    this._fetchAddress = (value) => {
      this._address = value;
      this._state.p = this._state.p + 1 & 65535;
      return this._result.read(this._addIndex, this._address);
    };
    this._addIndex = (value) => {
      this._address = this._address + this._state.x & 255;
      return this._result.read(this._fetchLo, this._address);
    };
    this._fetchLo = (value) => {
      this._operand = value;
      this._address = this._address + 1 & 255;
      return this._result.read(this._fetchHi, this._address);
    };
    this._fetchHi = (value) => {
      this._operand |= value << 8;
      return this._next(this._operand, this._state);
    };
    this._operand = 0;
    this._address = 0;
    this._result = new ResultImpl_default();
    this._state = state;
    this._next = next;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], IndexedIndirectX.prototype, "reset", 2);
__decorateClass([
  Immutable
], IndexedIndirectX.prototype, "_fetchAddress", 2);
__decorateClass([
  Immutable
], IndexedIndirectX.prototype, "_addIndex", 2);
__decorateClass([
  Immutable
], IndexedIndirectX.prototype, "_fetchLo", 2);
__decorateClass([
  Immutable
], IndexedIndirectX.prototype, "_fetchHi", 2);
__decorateClass([
  Immutable
], IndexedIndirectX.prototype, "_result", 2);
__decorateClass([
  Immutable
], IndexedIndirectX.prototype, "_state", 2);
__decorateClass([
  Immutable
], IndexedIndirectX.prototype, "_next", 2);
var indexedIndirectX = (state, next) => new IndexedIndirectX(state, next);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/addressing/indirectIndexedY.ts
var IndexedIndirectY = class {
  constructor(state, next = () => null, writeOp) {
    this.reset = () => this._result.read(this._fetchAddress, this._state.p);
    this._fetchAddress = (value) => {
      this._address = value;
      this._state.p = this._state.p + 1 & 65535;
      return this._result.read(this._fetchLo, this._address);
    };
    this._fetchLo = (value) => {
      this._operand = value;
      this._address = this._address + 1 & 255;
      return this._result.read(this._fetchHi, this._address);
    };
    this._fetchHi = (value) => {
      this._operand |= value << 8;
      this._carry = (this._operand & 255) + this._state.y > 255;
      this._operand = this._operand & 65280 | this._operand + this._state.y & 255;
      return this._carry || this._writeOp ? this._result.read(this._dereferenceAndCarry, this._operand) : this._next(this._operand, this._state);
    };
    this._dereferenceAndCarry = (value) => {
      if (this._carry) {
        this._operand = this._operand + 256 & 65535;
      }
      return this._next(this._operand, this._state);
    };
    this._operand = 0;
    this._address = 0;
    this._carry = false;
    this._result = new ResultImpl_default();
    this._state = state;
    this._next = next;
    this._writeOp = writeOp;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], IndexedIndirectY.prototype, "reset", 2);
__decorateClass([
  Immutable
], IndexedIndirectY.prototype, "_fetchAddress", 2);
__decorateClass([
  Immutable
], IndexedIndirectY.prototype, "_fetchLo", 2);
__decorateClass([
  Immutable
], IndexedIndirectY.prototype, "_fetchHi", 2);
__decorateClass([
  Immutable
], IndexedIndirectY.prototype, "_dereferenceAndCarry", 2);
__decorateClass([
  Immutable
], IndexedIndirectY.prototype, "_result", 2);
__decorateClass([
  Immutable
], IndexedIndirectY.prototype, "_state", 2);
__decorateClass([
  Immutable
], IndexedIndirectY.prototype, "_next", 2);
__decorateClass([
  Immutable
], IndexedIndirectY.prototype, "_writeOp", 2);
var indirectIndexedY = (state, next, writeOp) => new IndexedIndirectY(state, next, writeOp);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/addressing/zeroPage.ts
var ZeroPage = class {
  constructor(state, next = () => null) {
    this.reset = () => this._result.read(this._fetchAddress, this._state.p);
    this._fetchAddress = (value) => {
      this._operand = value;
      this._state.p = this._state.p + 1 & 65535;
      return this._next(this._operand, this._state);
    };
    this._operand = 0;
    this._result = new ResultImpl_default();
    this._state = state;
    this._next = next;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], ZeroPage.prototype, "reset", 2);
__decorateClass([
  Immutable
], ZeroPage.prototype, "_fetchAddress", 2);
__decorateClass([
  Immutable
], ZeroPage.prototype, "_result", 2);
__decorateClass([
  Immutable
], ZeroPage.prototype, "_state", 2);
__decorateClass([
  Immutable
], ZeroPage.prototype, "_next", 2);
var zeroPage = (state, next) => new ZeroPage(state, next);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/addressing/zeroPageIndexed.ts
var _ZeroPageIndexed = class _ZeroPageIndexed {
  constructor(state, indexExtractor, next) {
    this.reset = () => this._result.read(this._fetchAddress, this._state.p);
    this._fetchAddress = (value) => {
      this._operand = value;
      this._state.p = this._state.p + 1 & 65535;
      return this._result.read(this._addIndex, this._operand);
    };
    this._addIndex = (value) => {
      this._operand = this._operand + this._indexExtractor(this._state) & 255;
      return this._next(this._operand, this._state);
    };
    this._operand = 0;
    this._result = new ResultImpl_default();
    this._state = state;
    this._indexExtractor = indexExtractor;
    this._next = next;
    freezeImmutables(this);
  }
  static zeroPageX(state, next = () => null) {
    return new _ZeroPageIndexed(state, (s) => s.x, next);
  }
  static zeroPageY(state, next = () => null) {
    return new _ZeroPageIndexed(state, (s) => s.y, next);
  }
};
__decorateClass([
  Immutable
], _ZeroPageIndexed.prototype, "reset", 2);
__decorateClass([
  Immutable
], _ZeroPageIndexed.prototype, "_fetchAddress", 2);
__decorateClass([
  Immutable
], _ZeroPageIndexed.prototype, "_addIndex", 2);
__decorateClass([
  Immutable
], _ZeroPageIndexed.prototype, "_result", 2);
__decorateClass([
  Immutable
], _ZeroPageIndexed.prototype, "_state", 2);
__decorateClass([
  Immutable
], _ZeroPageIndexed.prototype, "_next", 2);
__decorateClass([
  Immutable
], _ZeroPageIndexed.prototype, "_indexExtractor", 2);
var ZeroPageIndexed = _ZeroPageIndexed;
var zeroPageX = (state, next) => ZeroPageIndexed.zeroPageX(state, next);
var zeroPageY = (state, next) => ZeroPageIndexed.zeroPageY(state, next);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/instruction/branch.ts
var Branch = class {
  constructor(state, predicate) {
    this.reset = () => this._result.read(this._fetchTarget, this._state.p).poll(true);
    this._fetchTarget = (value) => {
      this._operand = value;
      this._state.p = this._state.p + 1 & 65535;
      return this._predicate(this._state.flags) ? this._result.read(this._firstDummyRead, this._state.p) : null;
    };
    this._firstDummyRead = (value) => {
      this._target = this._state.p + (this._operand & 128 ? this._operand - 256 : this._operand) & 65535;
      if ((this._target & 65280) === (this._state.p & 65280)) {
        this._state.p = this._target;
        return null;
      }
      return this._result.read(this._secondDummyRead, this._state.p & 65280 | this._target & 255).poll(true);
    };
    this._secondDummyRead = (value) => {
      this._state.p = this._target;
      return null;
    };
    this._target = 0;
    this._operand = 0;
    this._result = new ResultImpl_default();
    this._state = state;
    this._predicate = predicate;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Branch.prototype, "reset", 2);
__decorateClass([
  Immutable
], Branch.prototype, "_fetchTarget", 2);
__decorateClass([
  Immutable
], Branch.prototype, "_firstDummyRead", 2);
__decorateClass([
  Immutable
], Branch.prototype, "_secondDummyRead", 2);
__decorateClass([
  Immutable
], Branch.prototype, "_result", 2);
__decorateClass([
  Immutable
], Branch.prototype, "_state", 2);
__decorateClass([
  Immutable
], Branch.prototype, "_predicate", 2);
var branch = (state, predicate) => new Branch(state, predicate);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/instruction/jsr.ts
var Jsr = class {
  constructor(state) {
    this.reset = () => this._result.read(this._fetchPcl, this._state.p);
    this._fetchPcl = (value) => {
      this._addressLo = value;
      this._state.p = this._state.p + 1 & 65535;
      return this._result.read(this._dummyStackRead, 256 + this._state.s);
    };
    this._dummyStackRead = () => this._result.write(this._pushPch, 256 + this._state.s, this._state.p >>> 8);
    this._pushPch = () => {
      this._state.s = this._state.s - 1 & 255;
      return this._result.write(this._pushPcl, 256 + this._state.s, this._state.p & 255);
    };
    this._pushPcl = () => {
      this._state.s = this._state.s - 1 & 255;
      return this._result.read(this._fetchPch, this._state.p);
    };
    this._fetchPch = (value) => {
      this._state.p = this._addressLo | value << 8;
      return null;
    };
    this._addressLo = 0;
    this._result = new ResultImpl_default();
    this._state = state;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Jsr.prototype, "_fetchPcl", 2);
__decorateClass([
  Immutable
], Jsr.prototype, "_dummyStackRead", 2);
__decorateClass([
  Immutable
], Jsr.prototype, "_pushPch", 2);
__decorateClass([
  Immutable
], Jsr.prototype, "_pushPcl", 2);
__decorateClass([
  Immutable
], Jsr.prototype, "_fetchPch", 2);
__decorateClass([
  Immutable
], Jsr.prototype, "_result", 2);
__decorateClass([
  Immutable
], Jsr.prototype, "_state", 2);
var jsr = (state) => new Jsr(state);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/instruction/readModifyWrite.ts
var ReadModifyWrite = class {
  constructor(state, operation) {
    this.reset = (address) => {
      this._address = address;
      return this._result.read(this._read, address);
    };
    this._read = (value) => {
      this._operand = value;
      return this._result.write(this._dummyWrite, this._address, this._operand);
    };
    this._dummyWrite = (value) => this._result.write(this._write, this._address, this._operation(this._operand, this._state));
    this._write = () => null;
    this._result = new ResultImpl_default();
    this._state = state;
    this._operation = operation;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], ReadModifyWrite.prototype, "reset", 2);
__decorateClass([
  Immutable
], ReadModifyWrite.prototype, "_read", 2);
__decorateClass([
  Immutable
], ReadModifyWrite.prototype, "_dummyWrite", 2);
__decorateClass([
  Immutable
], ReadModifyWrite.prototype, "_write", 2);
__decorateClass([
  Immutable
], ReadModifyWrite.prototype, "_result", 2);
__decorateClass([
  Immutable
], ReadModifyWrite.prototype, "_state", 2);
__decorateClass([
  Immutable
], ReadModifyWrite.prototype, "_operation", 2);
var readModifyWrite = (state, operation) => new ReadModifyWrite(state, operation);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/instruction/rts.ts
var Rts = class {
  constructor(state) {
    this.reset = () => this._result.read(this._dummyOperandRead, this._state.p);
    this._dummyOperandRead = () => this._result.read(this._dummyStackRead, 256 + this._state.s);
    this._dummyStackRead = () => {
      this._state.s = this._state.s + 1 & 255;
      return this._result.read(this._popPcl, 256 + this._state.s);
    };
    this._popPcl = (value) => {
      this._state.p = this._state.p & 65280 | value;
      this._state.s = this._state.s + 1 & 255;
      return this._result.read(this._popPch, 256 + this._state.s);
    };
    this._popPch = (value) => {
      this._state.p = this._state.p & 255 | value << 8;
      return this._result.read(this._incrementP, this._state.p);
    };
    this._incrementP = () => {
      this._state.p = this._state.p + 1 & 65535;
      return null;
    };
    this._result = new ResultImpl_default();
    this._state = state;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Rts.prototype, "reset", 2);
__decorateClass([
  Immutable
], Rts.prototype, "_dummyOperandRead", 2);
__decorateClass([
  Immutable
], Rts.prototype, "_dummyStackRead", 2);
__decorateClass([
  Immutable
], Rts.prototype, "_popPcl", 2);
__decorateClass([
  Immutable
], Rts.prototype, "_popPch", 2);
__decorateClass([
  Immutable
], Rts.prototype, "_incrementP", 2);
__decorateClass([
  Immutable
], Rts.prototype, "_result", 2);
__decorateClass([
  Immutable
], Rts.prototype, "_state", 2);
var rts = (state) => new Rts(state);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/instruction/nullaryOneCycle.ts
var NullaryOneCycle = class {
  constructor(state, operation) {
    this.reset = () => this._result.read(this._executeOperation, this._state.p).poll(true);
    this._executeOperation = () => {
      this._operation(this._state);
      return null;
    };
    this._result = new ResultImpl_default();
    this._state = state;
    this._operation = operation;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], NullaryOneCycle.prototype, "reset", 2);
__decorateClass([
  Immutable
], NullaryOneCycle.prototype, "_executeOperation", 2);
__decorateClass([
  Immutable
], NullaryOneCycle.prototype, "_result", 2);
__decorateClass([
  Immutable
], NullaryOneCycle.prototype, "_state", 2);
__decorateClass([
  Immutable
], NullaryOneCycle.prototype, "_operation", 2);
var nullaryOneCycle = (state, operation) => new NullaryOneCycle(state, operation);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/instruction/pull.ts
var Pull = class {
  constructor(state, operation) {
    this.reset = () => this._result.read(this._dummyRead, this._state.p).poll(true);
    this._dummyRead = () => this._result.read(this._incrementS, 256 + this._state.s);
    this._incrementS = () => {
      this._state.s = this._state.s + 1 & 255;
      return this._result.read(this._pull, 256 + this._state.s);
    };
    this._pull = (value) => (this._operation(this._state, value), null);
    this._result = new ResultImpl_default();
    this._state = state;
    this._operation = operation;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Pull.prototype, "reset", 2);
__decorateClass([
  Immutable
], Pull.prototype, "_dummyRead", 2);
__decorateClass([
  Immutable
], Pull.prototype, "_incrementS", 2);
__decorateClass([
  Immutable
], Pull.prototype, "_pull", 2);
__decorateClass([
  Immutable
], Pull.prototype, "_result", 2);
__decorateClass([
  Immutable
], Pull.prototype, "_state", 2);
__decorateClass([
  Immutable
], Pull.prototype, "_operation", 2);
var pull = (state, operation) => new Pull(state, operation);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/instruction/push.ts
var Push = class {
  constructor(state, operation) {
    this.reset = () => this._result.read(this._dummyRead, this._state.p);
    this._dummyRead = () => this._result.write(this._push, 256 + this._state.s, this._operation(this._state));
    this._push = () => {
      this._state.s = this._state.s - 1 & 255;
      return null;
    };
    this._result = new ResultImpl_default();
    this._state = state;
    this._operation = operation;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Push.prototype, "reset", 2);
__decorateClass([
  Immutable
], Push.prototype, "_dummyRead", 2);
__decorateClass([
  Immutable
], Push.prototype, "_push", 2);
__decorateClass([
  Immutable
], Push.prototype, "_result", 2);
__decorateClass([
  Immutable
], Push.prototype, "_state", 2);
__decorateClass([
  Immutable
], Push.prototype, "_operation", 2);
var push = (state, operation) => new Push(state, operation);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/instruction/rti.ts
var Rti = class {
  constructor(state) {
    this.reset = () => this._result.read(this._dummyOperandRead, this._state.p);
    this._dummyOperandRead = () => this._result.read(this._dummyStackRead, 256 + this._state.s);
    this._dummyStackRead = () => {
      this._state.s = this._state.s + 1 & 255;
      return this._result.read(this._popP, 256 + this._state.s);
    };
    this._popP = (value) => {
      this._state.flags = (value | CpuInterface.Flags.e) & ~CpuInterface.Flags.b;
      this._state.s = this._state.s + 1 & 255;
      return this._result.read(this._popPcl, 256 + this._state.s);
    };
    this._popPcl = (value) => {
      this._state.p = this._state.p & 65280 | value;
      this._state.s = this._state.s + 1 & 255;
      return this._result.read(this._popPch, 256 + this._state.s);
    };
    this._popPch = (value) => {
      this._state.p = this._state.p & 255 | value << 8;
      return null;
    };
    this._result = new ResultImpl_default();
    this._state = state;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Rti.prototype, "reset", 2);
__decorateClass([
  Immutable
], Rti.prototype, "_dummyOperandRead", 2);
__decorateClass([
  Immutable
], Rti.prototype, "_dummyStackRead", 2);
__decorateClass([
  Immutable
], Rti.prototype, "_popP", 2);
__decorateClass([
  Immutable
], Rti.prototype, "_popPcl", 2);
__decorateClass([
  Immutable
], Rti.prototype, "_popPch", 2);
__decorateClass([
  Immutable
], Rti.prototype, "_result", 2);
__decorateClass([
  Immutable
], Rti.prototype, "_state", 2);
var rti = (state) => new Rti(state);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/instruction/write.ts
var Write = class {
  constructor(state, operation) {
    this.reset = (operand) => this._result.write(() => null, operand, this._operation(this._state));
    this._result = new ResultImpl_default();
    this._state = state;
    this._operation = operation;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Write.prototype, "reset", 2);
__decorateClass([
  Immutable
], Write.prototype, "_result", 2);
__decorateClass([
  Immutable
], Write.prototype, "_state", 2);
__decorateClass([
  Immutable
], Write.prototype, "_operation", 2);
var write = (state, operation) => new Write(state, operation);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/ops.ts
function setFlagsNZ(operand, state) {
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z) | operand & 128 | (operand ? 0 : CpuInterface.Flags.z);
}
function genRmw(operand, state, operation) {
  const result = operation(operand);
  setFlagsNZ(result, state);
  return result;
}
function genNullary(state, operation) {
  setFlagsNZ(operation(state), state);
}
function genUnary(operand, state, operation) {
  setFlagsNZ(operation(operand, state), state);
  return null;
}
function adc(operand, state) {
  if (state.flags & CpuInterface.Flags.d) {
    const d0 = (operand & 15) + (state.a & 15) + (state.flags & CpuInterface.Flags.c), d1 = (operand >>> 4) + (state.a >>> 4) + (d0 > 9 ? 1 : 0);
    state.a = d0 % 10 | d1 % 10 << 4;
    state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | // negative
    (state.a ? 0 : CpuInterface.Flags.z) | // zero
    (d1 > 9 ? CpuInterface.Flags.c : 0);
  } else {
    const sum = state.a + operand + (state.flags & CpuInterface.Flags.c), result = sum & 255;
    state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c | CpuInterface.Flags.v) | result & 128 | // negative
    (result ? 0 : CpuInterface.Flags.z) | // zero
    sum >>> 8 | // carry
    (~(operand ^ state.a) & (result ^ operand) & 128) >>> 1;
    state.a = result;
  }
  return null;
}
function aslImmediate(state) {
  const old = state.a;
  state.a = state.a << 1 & 255;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | (state.a ? 0 : CpuInterface.Flags.z) | old >>> 7;
}
function aslRmw(operand, state) {
  const result = operand << 1 & 255;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | result & 128 | (result ? 0 : CpuInterface.Flags.z) | operand >>> 7;
  return result;
}
function bit(operand, state) {
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.v | CpuInterface.Flags.z) | operand & (CpuInterface.Flags.n | CpuInterface.Flags.v) | (operand & state.a ? 0 : CpuInterface.Flags.z);
  return null;
}
function cmp(operand, state, getRegister) {
  const diff = getRegister(state) + (~operand & 255) + 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | diff & 128 | (diff & 255 ? 0 : CpuInterface.Flags.z) | diff >>> 8;
}
function sbc(operand, state) {
  if (state.flags & CpuInterface.Flags.d) {
    const d0 = (state.a & 15) - (operand & 15) - (~state.flags & CpuInterface.Flags.c), d1 = (state.a >>> 4) - (operand >>> 4) - (d0 < 0 ? 1 : 0);
    state.a = (d0 < 0 ? 10 + d0 : d0) | (d1 < 0 ? 10 + d1 : d1) << 4;
    state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | // negative
    (state.a ? 0 : CpuInterface.Flags.z) | // zero
    (d1 < 0 ? 0 : CpuInterface.Flags.c);
  } else {
    operand = ~operand & 255;
    const sum = state.a + operand + (state.flags & CpuInterface.Flags.c), result = sum & 255;
    state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c | CpuInterface.Flags.v) | result & 128 | // negative
    (result ? 0 : CpuInterface.Flags.z) | // zero
    sum >>> 8 | // carry / borrow
    (~(operand ^ state.a) & (result ^ operand) & 128) >>> 1;
    state.a = result;
  }
  return null;
}
function lsrImmediate(state) {
  const old = state.a;
  state.a = state.a >>> 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | (state.a ? 0 : CpuInterface.Flags.z) | old & CpuInterface.Flags.c;
}
function lsrRmw(operand, state) {
  const result = operand >>> 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | result & 128 | (result ? 0 : CpuInterface.Flags.z) | operand & CpuInterface.Flags.c;
  return result;
}
function rolImmediate(state) {
  const old = state.a;
  state.a = state.a << 1 & 255 | state.flags & CpuInterface.Flags.c;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | (state.a ? 0 : CpuInterface.Flags.z) | old >>> 7;
}
function rolRmw(operand, state) {
  const result = operand << 1 & 255 | state.flags & CpuInterface.Flags.c;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | result & 128 | (result ? 0 : CpuInterface.Flags.z) | operand >>> 7;
  return result;
}
function rorImmediate(state) {
  const old = state.a;
  state.a = state.a >>> 1 | (state.flags & CpuInterface.Flags.c) << 7;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | (state.a ? 0 : CpuInterface.Flags.z) | old & CpuInterface.Flags.c;
}
function rorRmw(operand, state) {
  const result = operand >>> 1 | (state.flags & CpuInterface.Flags.c) << 7;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | result & 128 | (result ? 0 : CpuInterface.Flags.z) | operand & CpuInterface.Flags.c;
  return result;
}
function arr(operand, state) {
  state.a = (state.a & operand) >>> 1 | (state.flags & CpuInterface.Flags.c ? 128 : 0);
  state.flags = state.flags & ~(CpuInterface.Flags.c | CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.v) | (state.a & 64) >>> 6 | (state.a ? 0 : CpuInterface.Flags.z) | state.a & 128 | state.a & 64 ^ (state.a & 32) << 1;
}
function alr(operand, state) {
  const i = state.a & operand;
  state.a = i >>> 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | (state.a ? 0 : CpuInterface.Flags.z) | i & CpuInterface.Flags.c;
  return null;
}
function dcp(operand, state) {
  const result = operand + 255 & 255;
  const diff = state.a + (~result & 255) + 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | diff & 128 | (diff & 255 ? 0 : CpuInterface.Flags.z) | diff >>> 8;
  return result;
}
function axs(operand, state) {
  const value = (state.a & state.x) + (~operand & 255) + 1;
  state.x = value & 255;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.x & 128 | (state.x & 255 ? 0 : CpuInterface.Flags.z) | value >>> 8;
  return null;
}
function rra(operand, state) {
  const result = operand >>> 1 | (state.flags & CpuInterface.Flags.c) << 7;
  state.flags = state.flags & ~CpuInterface.Flags.c | operand & CpuInterface.Flags.c;
  adc(result, state);
  return result;
}
function rla(operand, state) {
  const result = operand << 1 & 255 | state.flags & CpuInterface.Flags.c;
  state.flags = state.flags & ~CpuInterface.Flags.c | operand >>> 7;
  setFlagsNZ(state.a &= result, state);
  return result;
}
function slo(operand, state) {
  state.flags = state.flags & ~CpuInterface.Flags.c | operand >>> 7;
  const result = operand << 1 & 255;
  state.a = state.a | result;
  setFlagsNZ(state.a, state);
  return result;
}
function aax(state) {
  const result = state.a & state.x;
  setFlagsNZ(result, state);
  return result;
}
function isc(operand, state) {
  const result = operand + 1 & 255;
  sbc(result, state);
  return result;
}
function aac(operand, state) {
  state.a &= operand;
  setFlagsNZ(state.a, state);
  state.flags = state.flags & ~CpuInterface.Flags.c | (state.a & 128) >>> 7;
  return null;
}

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/addressing/indirect.ts
var Indirect = class {
  constructor(state, next = () => null) {
    this.reset = () => this._result.read(this._fetchAddressLo, this._state.p);
    this._fetchAddressLo = (value) => {
      this._address = value;
      this._state.p = this._state.p + 1 & 65535;
      return this._result.read(this._fetchAddressHi, this._state.p);
    };
    this._fetchAddressHi = (value) => {
      this._address |= value << 8;
      this._state.p = this._state.p + 1 & 65535;
      return this._result.read(this._fetchLo, this._address);
    };
    this._fetchLo = (value) => {
      this._operand = value;
      if ((this._address & 255) === 255) {
        this._address &= 65280;
      } else {
        this._address = this._address + 1 & 65535;
      }
      return this._result.read(this._fetchHi, this._address);
    };
    this._fetchHi = (value) => {
      this._operand |= value << 8;
      return this._next(this._operand, this._state);
    };
    this._operand = 0;
    this._address = 0;
    this._result = new ResultImpl_default();
    this._state = state;
    this._next = next;
    freezeImmutables(this);
  }
};
__decorateClass([
  Immutable
], Indirect.prototype, "reset", 2);
__decorateClass([
  Immutable
], Indirect.prototype, "_fetchAddressLo", 2);
__decorateClass([
  Immutable
], Indirect.prototype, "_fetchAddressHi", 2);
__decorateClass([
  Immutable
], Indirect.prototype, "_fetchLo", 2);
__decorateClass([
  Immutable
], Indirect.prototype, "_fetchHi", 2);
__decorateClass([
  Immutable
], Indirect.prototype, "_result", 2);
__decorateClass([
  Immutable
], Indirect.prototype, "_state", 2);
__decorateClass([
  Immutable
], Indirect.prototype, "_next", 2);
var indirect = (state, next) => new Indirect(state, next);

// src/vendor/6502ts/upstream/src/machine/cpu/statemachine/Compiler.ts
var Compiler = class {
  constructor(_state) {
    this._state = _state;
  }
  compile(op) {
    const instruction = Instruction.opcodes[op];
    switch (instruction.operation) {
      case Instruction.Operation.adc:
        return this._createAddressing(instruction.addressingMode, adc, {
          deref: true
        });
      case Instruction.Operation.and:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => genUnary(o, s, (operand, state) => state.a = state.a & operand),
          {
            deref: true
          }
        );
      case Instruction.Operation.asl:
        return instruction.addressingMode === Instruction.AddressingMode.implied ? nullaryOneCycle(this._state, aslImmediate) : this._createAddressing(
          instruction.addressingMode,
          readModifyWrite(this._state, aslRmw).reset,
          { writeOp: true }
        );
      case Instruction.Operation.bit:
        return this._createAddressing(instruction.addressingMode, bit, {
          deref: true
        });
      case Instruction.Operation.brk:
        return brk(this._state);
      case Instruction.Operation.cmp:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => (cmp(o, s, (state) => state.a), null),
          {
            deref: true
          }
        );
      case Instruction.Operation.cpx:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => (cmp(o, s, (state) => state.x), null),
          {
            deref: true
          }
        );
      case Instruction.Operation.cpy:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => (cmp(o, s, (state) => state.y), null),
          {
            deref: true
          }
        );
      case Instruction.Operation.dec:
        return this._createAddressing(
          instruction.addressingMode,
          readModifyWrite(this._state, (s, o) => genRmw(s, o, (x) => x - 1 & 255)).reset,
          {
            writeOp: true
          }
        );
      case Instruction.Operation.dex:
        return nullaryOneCycle(this._state, (s) => genNullary(s, (state) => state.x = state.x - 1 & 255));
      case Instruction.Operation.dey:
        return nullaryOneCycle(this._state, (s) => genNullary(s, (state) => state.y = state.y - 1 & 255));
      case Instruction.Operation.inc:
        return this._createAddressing(
          instruction.addressingMode,
          readModifyWrite(this._state, (s, o) => genRmw(s, o, (x) => x + 1 & 255)).reset,
          {
            writeOp: true
          }
        );
      case Instruction.Operation.inx:
        return nullaryOneCycle(this._state, (s) => genNullary(s, (state) => state.x = state.x + 1 & 255));
      case Instruction.Operation.iny:
        return nullaryOneCycle(this._state, (s) => genNullary(s, (state) => state.y = state.y + 1 & 255));
      case Instruction.Operation.eor:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => genUnary(o, s, (operand, state) => state.a = state.a ^ operand),
          {
            deref: true
          }
        );
      case Instruction.Operation.jmp:
        return this._createAddressing(instruction.addressingMode, (o, s) => (s.p = o, null));
      case Instruction.Operation.jsr:
        return jsr(this._state);
      case Instruction.Operation.lda:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => genUnary(o, s, (operand, state) => state.a = operand),
          {
            deref: true
          }
        );
      case Instruction.Operation.ldx:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => genUnary(o, s, (operand, state) => state.x = operand),
          {
            deref: true
          }
        );
      case Instruction.Operation.ldy:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => genUnary(o, s, (operand, state) => state.y = operand),
          {
            deref: true
          }
        );
      case Instruction.Operation.lsr:
        return instruction.addressingMode === Instruction.AddressingMode.implied ? nullaryOneCycle(this._state, lsrImmediate) : this._createAddressing(
          instruction.addressingMode,
          readModifyWrite(this._state, lsrRmw).reset,
          { writeOp: true }
        );
      case Instruction.Operation.nop:
        return nullaryOneCycle(this._state, () => void 0);
      case Instruction.Operation.ora:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => genUnary(o, s, (operand, state) => state.a |= operand),
          { deref: true }
        );
      case Instruction.Operation.pha:
        return push(this._state, (s) => s.a);
      case Instruction.Operation.php:
        return push(this._state, (s) => s.flags | CpuInterface.Flags.b);
      case Instruction.Operation.pla:
        return pull(this._state, (s, o) => genNullary(s, (state) => state.a = o));
      case Instruction.Operation.plp:
        return pull(this._state, (s, o) => s.flags = (o | CpuInterface.Flags.e) & ~CpuInterface.Flags.b);
      case Instruction.Operation.rol:
        return instruction.addressingMode === Instruction.AddressingMode.implied ? nullaryOneCycle(this._state, rolImmediate) : this._createAddressing(
          instruction.addressingMode,
          readModifyWrite(this._state, rolRmw).reset,
          { writeOp: true }
        );
      case Instruction.Operation.ror:
        return instruction.addressingMode === Instruction.AddressingMode.implied ? nullaryOneCycle(this._state, rorImmediate) : this._createAddressing(
          instruction.addressingMode,
          readModifyWrite(this._state, rorRmw).reset,
          { writeOp: true }
        );
      case Instruction.Operation.rti:
        return rti(this._state);
      case Instruction.Operation.rts:
        return rts(this._state);
      case Instruction.Operation.sbc:
        return this._createAddressing(instruction.addressingMode, sbc, {
          deref: true
        });
      case Instruction.Operation.stx:
        return this._createAddressing(instruction.addressingMode, write(this._state, (s) => s.x).reset, {
          writeOp: true
        });
      case Instruction.Operation.sty:
        return this._createAddressing(instruction.addressingMode, write(this._state, (s) => s.y).reset, {
          writeOp: true
        });
      case Instruction.Operation.tax:
        return nullaryOneCycle(this._state, (s) => genNullary(s, (state) => state.x = state.a));
      case Instruction.Operation.tay:
        return nullaryOneCycle(this._state, (s) => genNullary(s, (state) => state.y = state.a));
      case Instruction.Operation.tsx:
        return nullaryOneCycle(this._state, (s) => genNullary(s, (state) => state.x = state.s));
      case Instruction.Operation.txa:
        return nullaryOneCycle(this._state, (s) => genNullary(s, (state) => state.a = state.x));
      case Instruction.Operation.txs:
        return nullaryOneCycle(this._state, (s) => s.s = s.x);
      case Instruction.Operation.tya:
        return nullaryOneCycle(this._state, (s) => genNullary(s, (state) => state.a = state.y));
      // Bramches
      case Instruction.Operation.bcc:
        return branch(this._state, (flags) => (flags & CpuInterface.Flags.c) === 0);
      case Instruction.Operation.bcs:
        return branch(this._state, (flags) => (flags & CpuInterface.Flags.c) > 0);
      case Instruction.Operation.bne:
        return branch(this._state, (flags) => (flags & CpuInterface.Flags.z) === 0);
      case Instruction.Operation.beq:
        return branch(this._state, (flags) => (flags & CpuInterface.Flags.z) > 0);
      case Instruction.Operation.bpl:
        return branch(this._state, (flags) => (flags & CpuInterface.Flags.n) === 0);
      case Instruction.Operation.bmi:
        return branch(this._state, (flags) => (flags & CpuInterface.Flags.n) > 0);
      case Instruction.Operation.bvc:
        return branch(this._state, (flags) => (flags & CpuInterface.Flags.v) === 0);
      case Instruction.Operation.bvs:
        return branch(this._state, (flags) => (flags & CpuInterface.Flags.v) > 0);
      // Flags
      case Instruction.Operation.sec:
        return nullaryOneCycle(this._state, (s) => s.flags |= CpuInterface.Flags.c);
      case Instruction.Operation.sed:
        return nullaryOneCycle(this._state, (s) => s.flags |= CpuInterface.Flags.d);
      case Instruction.Operation.sei:
        return nullaryOneCycle(this._state, (s) => s.flags |= CpuInterface.Flags.i);
      case Instruction.Operation.sta:
        return this._createAddressing(instruction.addressingMode, write(this._state, (s) => s.a).reset, {
          writeOp: true
        });
      case Instruction.Operation.clc:
        return nullaryOneCycle(this._state, (s) => s.flags &= ~CpuInterface.Flags.c);
      case Instruction.Operation.cld:
        return nullaryOneCycle(this._state, (s) => s.flags &= ~CpuInterface.Flags.d);
      case Instruction.Operation.cli:
        return nullaryOneCycle(this._state, (s) => s.flags &= ~CpuInterface.Flags.i);
      case Instruction.Operation.clv:
        return nullaryOneCycle(this._state, (s) => s.flags &= ~CpuInterface.Flags.v);
      // Undocumented opcodes
      case Instruction.Operation.dop:
      case Instruction.Operation.top:
        return this._createAddressing(instruction.addressingMode, () => null, { deref: true });
      case Instruction.Operation.aac:
        return this._createAddressing(instruction.addressingMode, aac);
      case Instruction.Operation.aax:
        return this._createAddressing(instruction.addressingMode, write(this._state, aax).reset, {
          writeOp: true
        });
      case Instruction.Operation.alr:
        return this._createAddressing(instruction.addressingMode, alr, {
          deref: true
        });
      case Instruction.Operation.arr:
        return this._createAddressing(instruction.addressingMode, (o, s) => (arr(o, s), null), {
          deref: true
        });
      case Instruction.Operation.axs:
        return this._createAddressing(instruction.addressingMode, axs, {
          deref: true
        });
      case Instruction.Operation.atx:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => genUnary(o, s, (operand, state) => state.x = state.a = state.a & operand),
          {
            deref: true
          }
        );
      case Instruction.Operation.dcp:
        return this._createAddressing(instruction.addressingMode, readModifyWrite(this._state, dcp).reset, {
          writeOp: true
        });
      case Instruction.Operation.isc:
        return this._createAddressing(instruction.addressingMode, readModifyWrite(this._state, isc).reset, {
          writeOp: true
        });
      case Instruction.Operation.lax:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => genUnary(o, s, (operand, state) => state.a = state.x = operand),
          {
            deref: true
          }
        );
      case Instruction.Operation.lar:
        return this._createAddressing(
          instruction.addressingMode,
          (o, s) => genUnary(o, s, (operand, state) => state.s = state.x = state.a = state.s & operand),
          { deref: true }
        );
      case Instruction.Operation.rla:
        return this._createAddressing(instruction.addressingMode, readModifyWrite(this._state, rla).reset, {
          writeOp: true
        });
      case Instruction.Operation.rra:
        return this._createAddressing(instruction.addressingMode, readModifyWrite(this._state, rra).reset, {
          writeOp: true
        });
      case Instruction.Operation.slo:
        return this._createAddressing(instruction.addressingMode, readModifyWrite(this._state, slo).reset, {
          writeOp: true
        });
      default:
        return null;
    }
  }
  _createAddressing(addressingMode, next, { deref = false, writeOp = false } = {}) {
    if (deref && addressingMode !== Instruction.AddressingMode.immediate) {
      next = dereference(this._state, next).reset;
    }
    switch (addressingMode) {
      case Instruction.AddressingMode.immediate:
        return immediate(this._state, next);
      case Instruction.AddressingMode.zeroPage:
        return zeroPage(this._state, next);
      case Instruction.AddressingMode.absolute:
        return absolute(this._state, next);
      case Instruction.AddressingMode.zeroPageX:
        return zeroPageX(this._state, next);
      case Instruction.AddressingMode.zeroPageY:
        return zeroPageY(this._state, next);
      case Instruction.AddressingMode.absoluteX:
        return absoluteX(this._state, next, writeOp);
      case Instruction.AddressingMode.absoluteY:
        return absoluteY(this._state, next, writeOp);
      case Instruction.AddressingMode.indexedIndirectX:
        return indexedIndirectX(this._state, next);
      case Instruction.AddressingMode.indirectIndexedY:
        return indirectIndexedY(this._state, next, writeOp);
      case Instruction.AddressingMode.indirect:
        return indirect(this._state, next);
      default:
        throw new Error(`invalid addressing mode ${addressingMode}`);
    }
  }
};
var Compiler_default = Compiler;

// src/vendor/6502ts/upstream/src/machine/cpu/StateMachineCpu.ts
var StateMachineCpu = class _StateMachineCpu {
  constructor(_bus, _rng) {
    this._bus = _bus;
    this._rng = _rng;
    this.executionState = CpuInterface.ExecutionState.boot;
    this.state = new CpuInterface.State();
    this._invalidInstructionCallback = null;
    this._interruptPending = false;
    this._nmiPending = false;
    this._halt = false;
    this._pollInterruptsAfterLastInstruction = false;
    this._lastInstructionPointer = 0;
    this._fetchCheckpoint = null;
    this._operations = new Array(255);
    this._opBoot = boot(this.state);
    this._opIrq = irq(this.state);
    this._opNmi = nmi(this.state);
    const compiler = new Compiler_default(this.state);
    for (let op = 0; op < 256; op++) {
      this._operations[op] = compiler.compile(op);
    }
    this.reset();
  }
  reset() {
    this.state.a = this._rng ? this._rng.int(255) : 0;
    this.state.x = this._rng ? this._rng.int(255) : 0;
    this.state.y = this._rng ? this._rng.int(255) : 0;
    this.state.s = 253;
    this.state.p = this._rng ? this._rng.int(65535) : 0;
    this.state.flags = (this._rng ? this._rng.int(255) : 0) | CpuInterface.Flags.i | CpuInterface.Flags.e | CpuInterface.Flags.b;
    this.state.irq = false;
    this.state.nmi = false;
    this.executionState = CpuInterface.ExecutionState.boot;
    this._interruptPending = false;
    this._nmiPending = false;
    this._halt = false;
    this._lastResult = this._opBoot.reset(void 0);
    this._lastInstructionPointer = 0;
    return this;
  }
  setInterrupt(i) {
    this._interruptPending = i;
    return this;
  }
  isInterrupt() {
    return this._interruptPending;
  }
  nmi() {
    this._nmiPending = true;
    return this;
  }
  halt() {
    this._halt = true;
    return this;
  }
  resume() {
    this._halt = false;
    return this;
  }
  isHalt() {
    return this._halt;
  }
  setInvalidInstructionCallback(callback) {
    this._invalidInstructionCallback = callback;
    return this;
  }
  getInvalidInstructionCallback() {
    return this._invalidInstructionCallback;
  }
  getLastInstructionPointer() {
    return this._lastInstructionPointer;
  }
  cycle() {
    if (this._halt && (!this._lastResult || this._lastResult.cycleType === StateMachineInterface_default.CycleType.read)) {
      return this;
    }
    if (this.executionState === CpuInterface.ExecutionState.fetch) {
      this._fetch();
      return this;
    }
    let value;
    switch (this._lastResult.cycleType) {
      case StateMachineInterface_default.CycleType.read:
        value = this._bus.read(this._lastResult.address);
        break;
      case StateMachineInterface_default.CycleType.write:
        value = this._lastResult.value;
        this._bus.write(this._lastResult.address, value);
        break;
      default:
        throw new Error("invalid cycle type");
    }
    if (this._lastResult.pollInterrupts) {
      this._pollInterrupts();
      this._lastResult.pollInterrupts = false;
      this._pollInterruptsAfterLastInstruction = false;
    }
    this._lastResult = this._lastResult.nextStep(value);
    if (this._lastResult === null) {
      this.executionState = CpuInterface.ExecutionState.fetch;
    }
    return this;
  }
  canCaptureFetchCheckpoint() {
    return this.executionState === CpuInterface.ExecutionState.fetch && this._lastResult === null;
  }
  captureFetchCheckpoint() {
    if (!this.canCaptureFetchCheckpoint()) {
      throw new Error("fetch checkpoint requires the CPU to be at an instruction fetch boundary");
    }
    const handle = new _StateMachineCpu.FetchCheckpoint();
    if (!Object.isFrozen(handle)) {
      Object.freeze(handle);
    }
    this._fetchCheckpoint = {
      handle,
      a: this.state.a,
      x: this.state.x,
      y: this.state.y,
      s: this.state.s,
      p: this.state.p,
      flags: this.state.flags,
      irq: this.state.irq,
      nmi: this.state.nmi,
      interruptPending: this._interruptPending,
      nmiPending: this._nmiPending,
      halt: this._halt,
      lastInstructionPointer: this._lastInstructionPointer,
      pollInterruptsAfterLastInstruction: this._pollInterruptsAfterLastInstruction
    };
    return handle;
  }
  restoreFetchCheckpoint(handle) {
    const slot = this._fetchCheckpoint;
    if (!slot || slot.handle !== handle) {
      throw new Error("fetch checkpoint handle is not the latest checkpoint of this CPU");
    }
    this.state.a = slot.a;
    this.state.x = slot.x;
    this.state.y = slot.y;
    this.state.s = slot.s;
    this.state.p = slot.p;
    this.state.flags = slot.flags;
    this.state.irq = slot.irq;
    this.state.nmi = slot.nmi;
    this._interruptPending = slot.interruptPending;
    this._nmiPending = slot.nmiPending;
    this._halt = slot.halt;
    this._lastInstructionPointer = slot.lastInstructionPointer;
    this._pollInterruptsAfterLastInstruction = slot.pollInterruptsAfterLastInstruction;
    this._lastResult = null;
    this.executionState = CpuInterface.ExecutionState.fetch;
    return this;
  }
  _fetch() {
    if (this._pollInterruptsAfterLastInstruction) {
      this._pollInterrupts();
    }
    this._lastInstructionPointer = this.state.p;
    let operation;
    const opcode = this._bus.read(this.state.p);
    if (this.state.nmi) {
      operation = this._opNmi;
      this._pollInterruptsAfterLastInstruction = false;
    } else if (this.state.irq) {
      operation = this._opIrq;
      this._pollInterruptsAfterLastInstruction = false;
    } else {
      operation = this._operations[opcode];
      this.state.p = this.state.p + 1 & 65535;
      this._pollInterruptsAfterLastInstruction = true;
    }
    if (!operation) {
      if (this._invalidInstructionCallback) {
        this._invalidInstructionCallback(this);
      }
      return;
    }
    this.executionState = CpuInterface.ExecutionState.execute;
    this._lastResult = operation.reset(void 0);
  }
  _pollInterrupts() {
    this.state.irq = false;
    if (this._nmiPending) {
      this.state.nmi = true;
      this._nmiPending = false;
      return;
    }
    if (this._interruptPending && !this.state.nmi && !(this.state.flags & CpuInterface.Flags.i)) {
      this.state.irq = true;
    }
  }
};
((StateMachineCpu2) => {
  class FetchCheckpoint {
  }
  StateMachineCpu2.FetchCheckpoint = FetchCheckpoint;
})(StateMachineCpu || (StateMachineCpu = {}));
var StateMachineCpu_default = StateMachineCpu;

// src/vendor/6502ts/upstream/src/machine/cpu/ops.ts
function restoreFlagsFromStack(state, bus) {
  state.s = state.s + 1 & 255;
  state.flags = (bus.read(256 + state.s) | CpuInterface.Flags.e) & ~CpuInterface.Flags.b;
}
function setFlagsNZ2(state, operand) {
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z) | operand & 128 | (operand ? 0 : CpuInterface.Flags.z);
}
function opAdc(state, bus, operand) {
  if (state.flags & CpuInterface.Flags.d) {
    const d0 = (operand & 15) + (state.a & 15) + (state.flags & CpuInterface.Flags.c), d1 = (operand >>> 4) + (state.a >>> 4) + (d0 > 9 ? 1 : 0);
    state.a = d0 % 10 | d1 % 10 << 4;
    state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | // negative
    (state.a ? 0 : CpuInterface.Flags.z) | // zero
    (d1 > 9 ? CpuInterface.Flags.c : 0);
  } else {
    const sum = state.a + operand + (state.flags & CpuInterface.Flags.c), result = sum & 255;
    state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c | CpuInterface.Flags.v) | result & 128 | // negative
    (result ? 0 : CpuInterface.Flags.z) | // zero
    sum >>> 8 | // carry
    (~(operand ^ state.a) & (result ^ operand) & 128) >>> 1;
    state.a = result;
  }
}
function opAnd(state, bus, operand) {
  state.a &= operand;
  setFlagsNZ2(state, state.a);
}
function opAslAcc(state) {
  const old = state.a;
  state.a = state.a << 1 & 255;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | (state.a ? 0 : CpuInterface.Flags.z) | old >>> 7;
}
function opAslMem(state, bus, operand) {
  const old = bus.read(operand), value = old << 1 & 255;
  bus.write(operand, value);
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | value & 128 | (value ? 0 : CpuInterface.Flags.z) | old >>> 7;
}
function opBit(state, bus, operand) {
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.v | CpuInterface.Flags.z) | operand & (CpuInterface.Flags.n | CpuInterface.Flags.v) | (operand & state.a ? 0 : CpuInterface.Flags.z);
}
function opBrk(state, bus) {
  const nextOpAddr = state.p + 1 & 65535;
  let vector = 65534;
  if (state.nmi) {
    vector = 65530;
    state.nmi = false;
  }
  state.nmi = state.irq = false;
  bus.write(state.s + 256, nextOpAddr >>> 8 & 255);
  state.s = state.s + 255 & 255;
  bus.write(state.s + 256, nextOpAddr & 255);
  state.s = state.s + 255 & 255;
  bus.write(state.s + 256, state.flags | CpuInterface.Flags.b);
  state.s = state.s + 255 & 255;
  state.flags |= CpuInterface.Flags.i;
  state.p = bus.readWord(vector);
}
function opClc(state) {
  state.flags &= ~CpuInterface.Flags.c;
}
function opCld(state) {
  state.flags &= ~CpuInterface.Flags.d;
}
function opCli(state) {
  state.flags &= ~CpuInterface.Flags.i;
}
function opClv(state) {
  state.flags &= ~CpuInterface.Flags.v;
}
function opCmp(state, bus, operand) {
  const diff = state.a + (~operand & 255) + 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | diff & 128 | (diff & 255 ? 0 : CpuInterface.Flags.z) | diff >>> 8;
}
function opCpx(state, bus, operand) {
  const diff = state.x + (~operand & 255) + 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | diff & 128 | (diff & 255 ? 0 : CpuInterface.Flags.z) | diff >>> 8;
}
function opCpy(state, bus, operand) {
  const diff = state.y + (~operand & 255) + 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | diff & 128 | (diff & 255 ? 0 : CpuInterface.Flags.z) | diff >>> 8;
}
function opDec(state, bus, operand) {
  const value = bus.read(operand) + 255 & 255;
  bus.write(operand, value);
  setFlagsNZ2(state, value);
}
function opDex(state) {
  state.x = state.x + 255 & 255;
  setFlagsNZ2(state, state.x);
}
function opEor(state, bus, operand) {
  state.a = state.a ^ operand;
  setFlagsNZ2(state, state.a);
}
function opDey(state) {
  state.y = state.y + 255 & 255;
  setFlagsNZ2(state, state.y);
}
function opInc(state, bus, operand) {
  const value = bus.read(operand) + 1 & 255;
  bus.write(operand, value);
  setFlagsNZ2(state, value);
}
function opInx(state) {
  state.x = state.x + 1 & 255;
  setFlagsNZ2(state, state.x);
}
function opIny(state) {
  state.y = state.y + 1 & 255;
  setFlagsNZ2(state, state.y);
}
function opJmp(state, bus, operand) {
  state.p = operand;
}
function opJsr(state, bus, operand) {
  const returnPtr = state.p + 1 & 65535, addrLo = bus.read(state.p);
  bus.read(256 + state.s);
  bus.write(256 + state.s, returnPtr >>> 8);
  state.s = state.s + 255 & 255;
  bus.write(256 + state.s, returnPtr & 255);
  state.s = state.s + 255 & 255;
  state.p = addrLo | bus.read(state.p + 1 & 65535) << 8;
}
function opLda(state, bus, operand, addressingMode) {
  state.a = addressingMode === Instruction.AddressingMode.immediate ? operand : bus.read(operand);
  setFlagsNZ2(state, state.a);
}
function opLdx(state, bus, operand, addressingMode) {
  state.x = addressingMode === Instruction.AddressingMode.immediate ? operand : bus.read(operand);
  setFlagsNZ2(state, state.x);
}
function opLdy(state, bus, operand, addressingMode) {
  state.y = addressingMode === Instruction.AddressingMode.immediate ? operand : bus.read(operand);
  setFlagsNZ2(state, state.y);
}
function opLsrAcc(state) {
  const old = state.a;
  state.a = state.a >>> 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | (state.a ? 0 : CpuInterface.Flags.z) | old & CpuInterface.Flags.c;
}
function opLsrMem(state, bus, operand) {
  const old = bus.read(operand), value = old >>> 1;
  bus.write(operand, value);
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | value & 128 | (value ? 0 : CpuInterface.Flags.z) | old & CpuInterface.Flags.c;
}
function opNop() {
}
function opOra(state, bus, operand) {
  state.a |= operand;
  setFlagsNZ2(state, state.a);
}
function opPhp(state, bus) {
  bus.write(256 + state.s, state.flags | CpuInterface.Flags.b);
  state.s = state.s + 255 & 255;
}
function opPlp(state, bus) {
  restoreFlagsFromStack(state, bus);
}
function opPha(state, bus) {
  bus.write(256 + state.s, state.a);
  state.s = state.s + 255 & 255;
}
function opPla(state, bus) {
  state.s = state.s + 1 & 255;
  state.a = bus.read(256 + state.s);
  setFlagsNZ2(state, state.a);
}
function opRolAcc(state) {
  const old = state.a;
  state.a = state.a << 1 & 255 | state.flags & CpuInterface.Flags.c;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | (state.a ? 0 : CpuInterface.Flags.z) | old >>> 7;
}
function opRolMem(state, bus, operand) {
  const old = bus.read(operand), value = old << 1 & 255 | state.flags & CpuInterface.Flags.c;
  bus.write(operand, value);
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | value & 128 | (value ? 0 : CpuInterface.Flags.z) | old >>> 7;
}
function opRorAcc(state) {
  const old = state.a;
  state.a = state.a >>> 1 | (state.flags & CpuInterface.Flags.c) << 7;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | (state.a ? 0 : CpuInterface.Flags.z) | old & CpuInterface.Flags.c;
}
function opRorMem(state, bus, operand) {
  const old = bus.read(operand), value = old >>> 1 | (state.flags & CpuInterface.Flags.c) << 7;
  bus.write(operand, value);
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | value & 128 | (value ? 0 : CpuInterface.Flags.z) | old & CpuInterface.Flags.c;
}
function opRti(state, bus) {
  let returnPtr;
  restoreFlagsFromStack(state, bus);
  state.s = state.s + 1 & 255;
  returnPtr = bus.read(256 + state.s);
  state.s = state.s + 1 & 255;
  returnPtr |= bus.read(256 + state.s) << 8;
  state.p = returnPtr;
}
function opRts(state, bus) {
  let returnPtr;
  bus.read(256 + state.s);
  state.s = state.s + 1 & 255;
  returnPtr = bus.read(256 + state.s);
  state.s = state.s + 1 & 255;
  returnPtr += bus.read(256 + state.s) << 8;
  state.p = returnPtr + 1 & 65535;
}
function opSbc(state, bus, operand) {
  if (state.flags & CpuInterface.Flags.d) {
    const d0 = (state.a & 15) - (operand & 15) - (~state.flags & CpuInterface.Flags.c), d1 = (state.a >>> 4) - (operand >>> 4) - (d0 < 0 ? 1 : 0);
    state.a = (d0 < 0 ? 10 + d0 : d0) | (d1 < 0 ? 10 + d1 : d1) << 4;
    state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | // negative
    (state.a ? 0 : CpuInterface.Flags.z) | // zero
    (d1 < 0 ? 0 : CpuInterface.Flags.c);
  } else {
    operand = ~operand & 255;
    const sum = state.a + operand + (state.flags & CpuInterface.Flags.c), result = sum & 255;
    state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c | CpuInterface.Flags.v) | result & 128 | // negative
    (result ? 0 : CpuInterface.Flags.z) | // zero
    sum >>> 8 | // carry / borrow
    (~(operand ^ state.a) & (result ^ operand) & 128) >>> 1;
    state.a = result;
  }
}
function opSec(state) {
  state.flags |= CpuInterface.Flags.c;
}
function opSed(state) {
  state.flags |= CpuInterface.Flags.d;
}
function opSei(state) {
  state.flags |= CpuInterface.Flags.i;
}
function opSta(state, bus, operand) {
  bus.write(operand, state.a);
}
function opStx(state, bus, operand) {
  bus.write(operand, state.x);
}
function opSty(state, bus, operand) {
  bus.write(operand, state.y);
}
function opTax(state) {
  state.x = state.a;
  setFlagsNZ2(state, state.a);
}
function opTay(state) {
  state.y = state.a;
  setFlagsNZ2(state, state.a);
}
function opTsx(state) {
  state.x = state.s;
  setFlagsNZ2(state, state.x);
}
function opTxa(state) {
  state.a = state.x;
  setFlagsNZ2(state, state.a);
}
function opTxs(state) {
  state.s = state.x;
}
function opTya(state) {
  state.a = state.y;
  setFlagsNZ2(state, state.a);
}
function opAlr(state, bus, operand) {
  const i = state.a & operand;
  state.a = i >>> 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.a & 128 | (state.a ? 0 : CpuInterface.Flags.z) | i & CpuInterface.Flags.c;
}
function opAxs(state, bus, operand) {
  const value = (state.a & state.x) + (~operand & 255) + 1;
  state.x = value & 255;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | state.x & 128 | (state.x & 255 ? 0 : CpuInterface.Flags.z) | value >>> 8;
}
function opDcp(state, bus, operand) {
  const value = bus.read(operand) + 255 & 255;
  bus.write(operand, value);
  const diff = state.a + (~value & 255) + 1;
  state.flags = state.flags & ~(CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.c) | diff & 128 | (diff & 255 ? 0 : CpuInterface.Flags.z) | diff >>> 8;
}
function opLax(state, bus, operand) {
  state.a = operand;
  state.x = operand;
  setFlagsNZ2(state, operand);
}
function opArr(state, bus, operand) {
  state.a = (state.a & operand) >>> 1 | (state.flags & CpuInterface.Flags.c ? 128 : 0);
  state.flags = state.flags & ~(CpuInterface.Flags.c | CpuInterface.Flags.n | CpuInterface.Flags.z | CpuInterface.Flags.v) | (state.a & 64) >>> 6 | (state.a ? 0 : CpuInterface.Flags.z) | state.a & 128 | state.a & 64 ^ (state.a & 32) << 1;
}
function opSlo(state, bus, operand) {
  let value = bus.read(operand);
  state.flags = state.flags & ~CpuInterface.Flags.c | value >>> 7;
  value = value << 1 & 255;
  bus.write(operand, value);
  state.a = state.a | value;
  setFlagsNZ2(state, state.a);
}
function opAax(state, bus, operand) {
  const value = state.x & state.a;
  bus.write(operand, value);
  setFlagsNZ2(state, value);
}
function opLar(state, bus, operand) {
  state.s = state.a = state.x = state.s & operand;
  setFlagsNZ2(state, state.a);
}
function opIsc(state, bus, operand) {
  const value = bus.read(operand) + 1 & 255;
  bus.write(operand, value);
  opSbc(state, bus, value);
}
function opAac(state, bus, operand) {
  state.a &= operand;
  setFlagsNZ2(state, state.a);
  state.flags = state.flags & ~CpuInterface.Flags.c | (state.a & 128) >>> 7;
}
function opAtx(state, bus, operand) {
  state.a &= operand;
  state.x = state.a;
  setFlagsNZ2(state, state.a);
}
function opRra(state, bus, operand) {
  const old = bus.read(operand), value = old >>> 1 | (state.flags & CpuInterface.Flags.c) << 7;
  bus.write(operand, value);
  state.flags = state.flags & ~CpuInterface.Flags.c | old & CpuInterface.Flags.c;
  opAdc(state, bus, value);
}
function opRla(state, bus, operand) {
  const old = bus.read(operand), value = old << 1 & 255 | state.flags & CpuInterface.Flags.c;
  bus.write(operand, value);
  state.flags = state.flags & ~CpuInterface.Flags.c | old >>> 7;
  opAnd(state, bus, value);
}

// src/vendor/6502ts/upstream/src/machine/cpu/BatchedAccessCpu.ts
function opBoot(state, bus) {
  state.p = bus.readWord(65532);
}
function dispatchInterrupt(state, bus, vector) {
  const nextOpAddr = state.p;
  if (state.nmi) {
    vector = 65530;
  }
  state.nmi = state.irq = false;
  bus.write(state.s + 256, nextOpAddr >>> 8 & 255);
  state.s = state.s + 255 & 255;
  bus.write(state.s + 256, nextOpAddr & 255);
  state.s = state.s + 255 & 255;
  bus.write(state.s + 256, state.flags & ~CpuInterface.Flags.b);
  state.s = state.s + 255 & 255;
  state.flags |= CpuInterface.Flags.i;
  state.p = bus.readWord(vector);
}
function opIrq(state, bus) {
  dispatchInterrupt(state, bus, 65534);
}
function opNmi(state, bus) {
  dispatchInterrupt(state, bus, 65530);
}
var BatchedAccessCpu = class {
  constructor(_bus, _rng) {
    this._bus = _bus;
    this._rng = _rng;
    this.executionState = CpuInterface.ExecutionState.boot;
    this.state = new CpuInterface.State();
    this._opCycles = 0;
    this._instructionCallback = null;
    this._invalidInstructionCallback = null;
    this._interruptPending = false;
    this._nmiPending = false;
    this._interuptCheck = 0 /* endOfInstruction */;
    this._halted = false;
    this._operand = 0;
    this._lastInstructionPointer = 0;
    this._currentAddressingMode = Instruction.AddressingMode.invalid;
    this._dereference = false;
    this.reset();
  }
  setInterrupt(irq2) {
    this._interruptPending = irq2;
    return this;
  }
  isInterrupt() {
    return this._interruptPending;
  }
  nmi() {
    this._nmiPending = true;
    return this;
  }
  halt() {
    this._halted = true;
    return this;
  }
  resume() {
    this._halted = false;
    return this;
  }
  isHalt() {
    return this._halted;
  }
  setInvalidInstructionCallback(callback) {
    this._invalidInstructionCallback = callback;
    return this;
  }
  getInvalidInstructionCallback() {
    return this._invalidInstructionCallback;
  }
  getLastInstructionPointer() {
    return this._lastInstructionPointer;
  }
  reset() {
    this.state.a = this._rng ? this._rng.int(255) : 0;
    this.state.x = this._rng ? this._rng.int(255) : 0;
    this.state.y = this._rng ? this._rng.int(255) : 0;
    this.state.s = 253;
    this.state.p = this._rng ? this._rng.int(65535) : 0;
    this.state.flags = (this._rng ? this._rng.int(255) : 0) | CpuInterface.Flags.i | CpuInterface.Flags.e | CpuInterface.Flags.b;
    this.state.irq = false;
    this.state.nmi = false;
    this.executionState = CpuInterface.ExecutionState.boot;
    this._opCycles = 7;
    this._interruptPending = false;
    this._nmiPending = false;
    this._instructionCallback = opBoot;
    return this;
  }
  cycle() {
    if (this._halted) {
      return this;
    }
    switch (this.executionState) {
      case CpuInterface.ExecutionState.boot:
      case CpuInterface.ExecutionState.execute:
        if (--this._opCycles === 0) {
          if (this._dereference) {
            this._operand = this._bus.read(this._operand);
          }
          if (this._interuptCheck === 1 /* beforeOp */) {
            this._checkForInterrupts();
          }
          this._instructionCallback(this.state, this._bus, this._operand, this._currentAddressingMode);
          this.executionState = CpuInterface.ExecutionState.fetch;
          if (this._interuptCheck === 0 /* endOfInstruction */) {
            this._checkForInterrupts();
          }
        }
        break;
      case CpuInterface.ExecutionState.fetch:
        if (this.state.nmi) {
          this._instructionCallback = opNmi;
          this._opCycles = 6;
          this.state.nmi = this.state.irq = false;
          this._interuptCheck = 1 /* beforeOp */;
          this.executionState = CpuInterface.ExecutionState.execute;
          return this;
        }
        if (this.state.irq) {
          this._instructionCallback = opIrq;
          this._opCycles = 6;
          this.state.nmi = this.state.irq = false;
          this._interuptCheck = 1 /* beforeOp */;
          this.executionState = CpuInterface.ExecutionState.execute;
          return this;
        }
        this._fetch();
        break;
    }
    return this;
  }
  _fetch() {
    const instruction = Instruction.opcodes[this._bus.read(this.state.p)];
    let addressingMode = instruction.addressingMode, dereference2 = false, slowIndexedAccess = false;
    this._lastInstructionPointer = this.state.p;
    this._currentAddressingMode = addressingMode;
    this._interuptCheck = 0 /* endOfInstruction */;
    switch (instruction.operation) {
      case Instruction.Operation.adc:
        this._opCycles = 0;
        this._instructionCallback = opAdc;
        dereference2 = true;
        break;
      case Instruction.Operation.and:
        this._opCycles = 0;
        this._instructionCallback = opAnd;
        dereference2 = true;
        break;
      case Instruction.Operation.asl:
        if (addressingMode === Instruction.AddressingMode.implied) {
          this._opCycles = 1;
          this._instructionCallback = opAslAcc;
        } else {
          this._opCycles = 3;
          this._instructionCallback = opAslMem;
          slowIndexedAccess = true;
        }
        break;
      case Instruction.Operation.bcc:
        if (this.state.flags & CpuInterface.Flags.c) {
          addressingMode = Instruction.AddressingMode.implied;
          this._instructionCallback = opNop;
          this.state.p = this.state.p + 1 & 65535;
          this._opCycles = 1;
        } else {
          this._instructionCallback = opJmp;
          this._opCycles = 0;
        }
        break;
      case Instruction.Operation.bcs:
        if (this.state.flags & CpuInterface.Flags.c) {
          this._instructionCallback = opJmp;
          this._opCycles = 0;
        } else {
          addressingMode = Instruction.AddressingMode.implied;
          this._instructionCallback = opNop;
          this.state.p = this.state.p + 1 & 65535;
          this._opCycles = 1;
        }
        break;
      case Instruction.Operation.beq:
        if (this.state.flags & CpuInterface.Flags.z) {
          this._instructionCallback = opJmp;
          this._opCycles = 0;
        } else {
          addressingMode = Instruction.AddressingMode.implied;
          this._instructionCallback = opNop;
          this.state.p = this.state.p + 1 & 65535;
          this._opCycles = 1;
        }
        break;
      case Instruction.Operation.bit:
        this._opCycles = 0;
        this._instructionCallback = opBit;
        dereference2 = true;
        break;
      case Instruction.Operation.bmi:
        if (this.state.flags & CpuInterface.Flags.n) {
          this._instructionCallback = opJmp;
          this._opCycles = 0;
        } else {
          addressingMode = Instruction.AddressingMode.implied;
          this._instructionCallback = opNop;
          this.state.p = this.state.p + 1 & 65535;
          this._opCycles = 1;
        }
        break;
      case Instruction.Operation.bne:
        if (this.state.flags & CpuInterface.Flags.z) {
          addressingMode = Instruction.AddressingMode.implied;
          this._instructionCallback = opNop;
          this.state.p = this.state.p + 1 & 65535;
          this._opCycles = 1;
        } else {
          this._instructionCallback = opJmp;
          this._opCycles = 0;
        }
        break;
      case Instruction.Operation.bpl:
        if (this.state.flags & CpuInterface.Flags.n) {
          addressingMode = Instruction.AddressingMode.implied;
          this._instructionCallback = opNop;
          this.state.p = this.state.p + 1 & 65535;
          this._opCycles = 1;
        } else {
          this._instructionCallback = opJmp;
          this._opCycles = 0;
        }
        break;
      case Instruction.Operation.bvc:
        if (this.state.flags & CpuInterface.Flags.v) {
          addressingMode = Instruction.AddressingMode.implied;
          this._instructionCallback = opNop;
          this.state.p = this.state.p + 1 & 65535;
          this._opCycles = 1;
        } else {
          this._instructionCallback = opJmp;
          this._opCycles = 0;
        }
        break;
      case Instruction.Operation.bvs:
        if (this.state.flags & CpuInterface.Flags.v) {
          this._instructionCallback = opJmp;
          this._opCycles = 0;
        } else {
          addressingMode = Instruction.AddressingMode.implied;
          this._instructionCallback = opNop;
          this.state.p = this.state.p + 1 & 65535;
          this._opCycles = 1;
        }
        break;
      case Instruction.Operation.brk:
        this._opCycles = 6;
        this._instructionCallback = opBrk;
        this._interuptCheck = 1 /* beforeOp */;
        break;
      case Instruction.Operation.clc:
        this._opCycles = 1;
        this._instructionCallback = opClc;
        break;
      case Instruction.Operation.cld:
        this._opCycles = 1;
        this._instructionCallback = opCld;
        break;
      case Instruction.Operation.cli:
        this._opCycles = 1;
        this._instructionCallback = opCli;
        this._interuptCheck = 1 /* beforeOp */;
        break;
      case Instruction.Operation.clv:
        this._opCycles = 1;
        this._instructionCallback = opClv;
        break;
      case Instruction.Operation.cmp:
        this._opCycles = 0;
        this._instructionCallback = opCmp;
        dereference2 = true;
        break;
      case Instruction.Operation.cpx:
        this._opCycles = 0;
        this._instructionCallback = opCpx;
        dereference2 = true;
        break;
      case Instruction.Operation.cpy:
        this._opCycles = 0;
        this._instructionCallback = opCpy;
        dereference2 = true;
        break;
      case Instruction.Operation.dec:
        this._opCycles = 3;
        this._instructionCallback = opDec;
        slowIndexedAccess = true;
        break;
      case Instruction.Operation.dex:
        this._opCycles = 1;
        this._instructionCallback = opDex;
        break;
      case Instruction.Operation.dey:
        this._opCycles = 1;
        this._instructionCallback = opDey;
        break;
      case Instruction.Operation.eor:
        this._opCycles = 0;
        this._instructionCallback = opEor;
        dereference2 = true;
        break;
      case Instruction.Operation.inc:
        this._opCycles = 3;
        this._instructionCallback = opInc;
        slowIndexedAccess = true;
        break;
      case Instruction.Operation.inx:
        this._opCycles = 1;
        this._instructionCallback = opInx;
        break;
      case Instruction.Operation.iny:
        this._opCycles = 1;
        this._instructionCallback = opIny;
        break;
      case Instruction.Operation.jmp:
        this._opCycles = 0;
        this._instructionCallback = opJmp;
        break;
      case Instruction.Operation.jsr:
        this._opCycles = 5;
        this._instructionCallback = opJsr;
        break;
      case Instruction.Operation.lda:
        this._opCycles = addressingMode === Instruction.AddressingMode.immediate ? 0 : 1;
        this._instructionCallback = opLda;
        break;
      case Instruction.Operation.ldx:
        this._opCycles = addressingMode === Instruction.AddressingMode.immediate ? 0 : 1;
        this._instructionCallback = opLdx;
        break;
      case Instruction.Operation.ldy:
        this._opCycles = addressingMode === Instruction.AddressingMode.immediate ? 0 : 1;
        this._instructionCallback = opLdy;
        break;
      case Instruction.Operation.lsr:
        if (addressingMode === Instruction.AddressingMode.implied) {
          this._opCycles = 1;
          this._instructionCallback = opLsrAcc;
        } else {
          this._opCycles = 3;
          this._instructionCallback = opLsrMem;
          slowIndexedAccess = true;
        }
        break;
      case Instruction.Operation.nop:
        this._opCycles = 1;
        this._instructionCallback = opNop;
        break;
      case Instruction.Operation.dop:
      case Instruction.Operation.top:
        this._opCycles = 0;
        dereference2 = true;
        this._instructionCallback = opNop;
        break;
      case Instruction.Operation.ora:
        this._opCycles = 0;
        this._instructionCallback = opOra;
        dereference2 = true;
        break;
      case Instruction.Operation.php:
        this._opCycles = 2;
        this._instructionCallback = opPhp;
        break;
      case Instruction.Operation.pha:
        this._opCycles = 2;
        this._instructionCallback = opPha;
        break;
      case Instruction.Operation.pla:
        this._opCycles = 3;
        this._instructionCallback = opPla;
        break;
      case Instruction.Operation.plp:
        this._opCycles = 3;
        this._instructionCallback = opPlp;
        this._interuptCheck = 1 /* beforeOp */;
        break;
      case Instruction.Operation.rol:
        if (addressingMode === Instruction.AddressingMode.implied) {
          this._opCycles = 1;
          this._instructionCallback = opRolAcc;
        } else {
          this._opCycles = 3;
          this._instructionCallback = opRolMem;
          slowIndexedAccess = true;
        }
        break;
      case Instruction.Operation.ror:
        if (addressingMode === Instruction.AddressingMode.implied) {
          this._opCycles = 1;
          this._instructionCallback = opRorAcc;
        } else {
          this._opCycles = 3;
          this._instructionCallback = opRorMem;
          slowIndexedAccess = true;
        }
        break;
      case Instruction.Operation.rti:
        this._opCycles = 5;
        this._instructionCallback = opRti;
        break;
      case Instruction.Operation.rts:
        this._opCycles = 5;
        this._instructionCallback = opRts;
        break;
      case Instruction.Operation.sbc:
        this._opCycles = 0;
        this._instructionCallback = opSbc;
        dereference2 = true;
        break;
      case Instruction.Operation.sec:
        this._opCycles = 1;
        this._instructionCallback = opSec;
        break;
      case Instruction.Operation.sed:
        this._opCycles = 1;
        this._instructionCallback = opSed;
        break;
      case Instruction.Operation.sei:
        this._opCycles = 1;
        this._instructionCallback = opSei;
        this._interuptCheck = 1 /* beforeOp */;
        break;
      case Instruction.Operation.sta:
        this._opCycles = 1;
        this._instructionCallback = opSta;
        slowIndexedAccess = true;
        break;
      case Instruction.Operation.stx:
        this._opCycles = 1;
        this._instructionCallback = opStx;
        slowIndexedAccess = true;
        break;
      case Instruction.Operation.sty:
        this._opCycles = 1;
        this._instructionCallback = opSty;
        slowIndexedAccess = true;
        break;
      case Instruction.Operation.tax:
        this._opCycles = 1;
        this._instructionCallback = opTax;
        break;
      case Instruction.Operation.tay:
        this._opCycles = 1;
        this._instructionCallback = opTay;
        break;
      case Instruction.Operation.tsx:
        this._opCycles = 1;
        this._instructionCallback = opTsx;
        break;
      case Instruction.Operation.txa:
        this._opCycles = 1;
        this._instructionCallback = opTxa;
        break;
      case Instruction.Operation.txs:
        this._opCycles = 1;
        this._instructionCallback = opTxs;
        break;
      case Instruction.Operation.tya:
        this._opCycles = 1;
        this._instructionCallback = opTya;
        break;
      case Instruction.Operation.arr:
        this._opCycles = 0;
        this._instructionCallback = opArr;
        break;
      case Instruction.Operation.alr:
        this._opCycles = 0;
        this._instructionCallback = opAlr;
        break;
      case Instruction.Operation.axs:
        this._opCycles = 0;
        this._instructionCallback = opAxs;
        break;
      case Instruction.Operation.dcp:
        this._opCycles = 3;
        this._instructionCallback = opDcp;
        slowIndexedAccess = true;
        break;
      case Instruction.Operation.lax:
        this._opCycles = 0;
        this._instructionCallback = opLax;
        dereference2 = true;
        break;
      case Instruction.Operation.slo:
        this._opCycles = 3;
        this._instructionCallback = opSlo;
        slowIndexedAccess = true;
        dereference2 = false;
        break;
      case Instruction.Operation.aax:
        this._opCycles = 1;
        this._instructionCallback = opAax;
        break;
      case Instruction.Operation.lar:
        this._opCycles = 0;
        this._instructionCallback = opLar;
        dereference2 = true;
        break;
      case Instruction.Operation.isc:
        this._opCycles = 3;
        this._instructionCallback = opIsc;
        slowIndexedAccess = true;
        break;
      case Instruction.Operation.aac:
        this._opCycles = 0;
        this._instructionCallback = opAac;
        break;
      case Instruction.Operation.atx:
        this._opCycles = 0;
        this._instructionCallback = opAtx;
        break;
      case Instruction.Operation.rra:
        this._opCycles = 3;
        dereference2 = false;
        slowIndexedAccess = true;
        this._instructionCallback = opRra;
        break;
      case Instruction.Operation.rla:
        this._opCycles = 3;
        dereference2 = false;
        slowIndexedAccess = true;
        this._instructionCallback = opRla;
        break;
      default:
        if (this._invalidInstructionCallback) {
          this._invalidInstructionCallback(this);
        }
        return;
    }
    this.state.p = this.state.p + 1 & 65535;
    let value, base;
    switch (addressingMode) {
      case Instruction.AddressingMode.immediate:
        this._operand = this._bus.read(this.state.p);
        dereference2 = false;
        this.state.p = this.state.p + 1 & 65535;
        this._opCycles++;
        break;
      case Instruction.AddressingMode.zeroPage:
        this._operand = this._bus.read(this.state.p);
        this.state.p = this.state.p + 1 & 65535;
        this._opCycles++;
        break;
      case Instruction.AddressingMode.absolute:
        this._operand = this._bus.readWord(this.state.p);
        this.state.p = this.state.p + 2 & 65535;
        this._opCycles += 2;
        break;
      case Instruction.AddressingMode.indirect:
        value = this._bus.readWord(this.state.p);
        if ((value & 255) === 255) {
          this._operand = this._bus.read(value) + (this._bus.read(value & 65280) << 8);
        } else {
          this._operand = this._bus.readWord(value);
        }
        this.state.p = this.state.p + 2 & 65535;
        this._opCycles += 4;
        break;
      case Instruction.AddressingMode.relative:
        value = this._bus.read(this.state.p);
        value = value & 128 ? -(~(value - 1) & 255) : value;
        this._operand = this.state.p + value + 65537 & 65535;
        this.state.p = this.state.p + 1 & 65535;
        this._opCycles += (this._operand & 65280) !== (this.state.p & 65280) ? 3 : 2;
        break;
      case Instruction.AddressingMode.zeroPageX:
        base = this._bus.read(this.state.p);
        this._bus.read(base);
        this._operand = base + this.state.x & 255;
        this.state.p = this.state.p + 1 & 65535;
        this._opCycles += 2;
        break;
      case Instruction.AddressingMode.absoluteX:
        value = this._bus.readWord(this.state.p);
        this._operand = value + this.state.x & 65535;
        if ((this._operand & 65280) !== (value & 65280)) {
          this._bus.read(value & 65280 | this._operand & 255);
        }
        this._opCycles += slowIndexedAccess || (this._operand & 65280) !== (value & 65280) ? 3 : 2;
        this.state.p = this.state.p + 2 & 65535;
        break;
      case Instruction.AddressingMode.zeroPageY:
        base = this._bus.read(this.state.p);
        this._bus.read(base);
        this._operand = base + this.state.y & 255;
        this.state.p = this.state.p + 1 & 65535;
        this._opCycles += 2;
        break;
      case Instruction.AddressingMode.absoluteY:
        value = this._bus.readWord(this.state.p);
        this._operand = value + this.state.y & 65535;
        if ((this._operand & 65280) !== (value & 65280)) {
          this._bus.read(value & 65280 | this._operand & 255);
        }
        this._opCycles += slowIndexedAccess || (this._operand & 65280) !== (value & 65280) ? 3 : 2;
        this.state.p = this.state.p + 2 & 65535;
        break;
      case Instruction.AddressingMode.indexedIndirectX:
        base = this._bus.read(this.state.p);
        this._bus.read(base);
        value = base + this.state.x & 255;
        if (value === 255) {
          this._operand = this._bus.read(255) + (this._bus.read(0) << 8);
        } else {
          this._operand = this._bus.readWord(value);
        }
        this._opCycles += 4;
        this.state.p = this.state.p + 1 & 65535;
        break;
      case Instruction.AddressingMode.indirectIndexedY:
        value = this._bus.read(this.state.p);
        if (value === 255) {
          value = this._bus.read(255) + (this._bus.read(0) << 8);
        } else {
          value = this._bus.readWord(value);
        }
        this._operand = value + this.state.y & 65535;
        if ((this._operand & 65280) !== (value & 65280)) {
          this._bus.read(value & 65280 | this._operand & 255);
        }
        this._opCycles += slowIndexedAccess || (value & 65280) !== (this._operand & 65280) ? 4 : 3;
        this.state.p = this.state.p + 1 & 65535;
        break;
    }
    this._dereference = dereference2;
    if (dereference2) {
      this._opCycles++;
    }
    this.executionState = CpuInterface.ExecutionState.execute;
  }
  _checkForInterrupts() {
    if (this._nmiPending) {
      this.state.irq = false;
      this.state.nmi = true;
      this._nmiPending = false;
    }
    if (this._interruptPending && !this.state.nmi && !(this.state.flags & CpuInterface.Flags.i)) {
      this.state.irq = true;
    }
  }
};

// src/vendor/6502ts/upstream/src/machine/cpu/Factory.ts
var Factory = class _Factory {
  constructor(_type) {
    this._type = _type;
  }
  create(bus, rng) {
    switch (this._type) {
      case _Factory.Type.stateMachine:
        return new StateMachineCpu_default(bus, rng);
      case _Factory.Type.batchedAccess:
        return new BatchedAccessCpu(bus, rng);
      default:
        throw new Error("invalid CPU type");
    }
  }
};
((Factory2) => {
  let Type;
  ((Type2) => {
    Type2[Type2["stateMachine"] = 0] = "stateMachine";
    Type2[Type2["batchedAccess"] = 1] = "batchedAccess";
  })(Type = Factory2.Type || (Factory2.Type = {}));
})(Factory || (Factory = {}));
var Factory_default = Factory;

// src/vendor/6502ts/upstream/src/machine/stella/Config.ts
var Config;
((Config2) => {
  let TvMode;
  ((TvMode2) => {
    TvMode2[TvMode2["ntsc"] = 0] = "ntsc";
    TvMode2[TvMode2["pal"] = 1] = "pal";
    TvMode2[TvMode2["secam"] = 2] = "secam";
  })(TvMode = Config2.TvMode || (Config2.TvMode = {}));
  let ControllerType;
  ((ControllerType2) => {
    ControllerType2[ControllerType2["joystick"] = 0] = "joystick";
    ControllerType2[ControllerType2["paddles"] = 1] = "paddles";
    ControllerType2[ControllerType2["keypad"] = 2] = "keypad";
  })(ControllerType = Config2.ControllerType || (Config2.ControllerType = {}));
  function create(config = {}) {
    return {
      tvMode: 0 /* ntsc */,
      enableAudio: true,
      randomSeed: -1,
      frameStart: -1,
      pcmAudio: false,
      cpuType: Factory_default.Type.stateMachine,
      controllerPort0: 0 /* joystick */,
      controllerPort1: 0 /* joystick */,
      ...config
    };
  }
  Config2.create = create;
  function getClockHz(config) {
    switch (config.tvMode) {
      case 0 /* ntsc */:
        return 262 * 228 * 60;
      case 1 /* pal */:
      case 2 /* secam */:
        return 312 * 228 * 50;
    }
  }
  Config2.getClockHz = getClockHz;
})(Config || (Config = {}));

// src/vendor/6502ts/upstream/src/machine/stella/Pia.ts
var Pia = class _Pia {
  constructor(_config, _controlPanel, _joystick0, _joystick1, _paddles, _keypads, _rng) {
    this._config = _config;
    this._controlPanel = _controlPanel;
    this._joystick0 = _joystick0;
    this._joystick1 = _joystick1;
    this._paddles = _paddles;
    this._keypads = _keypads;
    this._rng = _rng;
    this.trap = new Event();
    this.ram = new Uint8Array(128);
    this._bus = null;
    this._timerValue = 255;
    this._subTimer = 0;
    this._timerDivide = 1024;
    this._interruptFlag = 0;
    this._timerWrapped = false;
    this._flagSetDuringThisCycle = false;
    this._latestCheckpoint = null;
    this.reset();
  }
  reset() {
    for (let i = 0; i < 128; i++) {
      this.ram[i] = this._rng ? this._rng.int(255) : 0;
    }
    this._interruptFlag = 0;
    this._flagSetDuringThisCycle = false;
    this._timerDivide = 1024;
    this._subTimer = 0;
    this._rng.int(255);
    this._timerValue = 0;
    this._timerWrapped = false;
  }
  read(address) {
    if (address & 512) {
      if (address & 4) {
        return this._readTimer(address);
      } else {
        return this._readIo(address);
      }
    } else {
      return this.ram[address & 127];
    }
  }
  peek(address) {
    if (address & 512) {
      if (address & 4) {
        return this._peekTimer(address);
      } else {
        return this._readIo(address);
      }
    } else {
      return this.ram[address & 127];
    }
  }
  write(address, value) {
    if (address & 512) {
      if (address & 4) {
        return this._writeTimer(address, value);
      } else {
        return this._writeIo(address, value);
      }
    } else {
      this.ram[address & 127] = value;
    }
  }
  cycle() {
    this._cycleTimer();
  }
  getDebugState() {
    return `divider: ${this._timerDivide} raw timer: INTIM: ${this._timerValue}`;
  }
  setBus(bus) {
    this._bus = bus;
    return this;
  }
  /**
   * Capture RIOT RAM, timer and interrupt latch state in memory. Returns a frozen
   * opaque handle; the data is held privately and is not reachable through it.
   * Only the most recent handle captured from this instance can be restored.
   */
  captureCheckpoint() {
    const handle = Object.freeze(/* @__PURE__ */ Object.create(null));
    checkpointStates2.set(handle, {
      ram: this.ram.slice(),
      timerValue: this._timerValue,
      subTimer: this._subTimer,
      timerDivide: this._timerDivide,
      interruptFlag: this._interruptFlag,
      timerWrapped: this._timerWrapped,
      flagSetDuringThisCycle: this._flagSetDuringThisCycle
    });
    this._latestCheckpoint = handle;
    return handle;
  }
  /**
   * Restore state captured by captureCheckpoint(). Writes the original fields only:
   * no reset, bus access, event dispatch, callback or timer cycle is performed.
   */
  restoreCheckpoint(handle) {
    const state = handle !== null && typeof handle === "object" ? checkpointStates2.get(handle) : void 0;
    if (!state || handle !== this._latestCheckpoint) {
      throw new Error("Pia: invalid or stale checkpoint handle");
    }
    this.ram.set(state.ram);
    this._timerValue = state.timerValue;
    this._subTimer = state.subTimer;
    this._timerDivide = state.timerDivide;
    this._interruptFlag = state.interruptFlag;
    this._timerWrapped = state.timerWrapped;
    this._flagSetDuringThisCycle = state.flagSetDuringThisCycle;
  }
  _writeIo(address, value) {
    switch (address) {
      case _Pia.Registers.swcha:
        this._keypads.swcha(value);
        break;
      case _Pia.Registers.swacnt:
        this._keypads.swacnt(value);
        break;
    }
  }
  _writeTimer(address, value) {
    this._interruptFlag = 0;
    switch (address & 663) {
      case _Pia.Registers.t1024t:
        return this._setTimer(1024, value);
      case _Pia.Registers.tim64t:
        return this._setTimer(64, value);
      case _Pia.Registers.tim8t:
        return this._setTimer(8, value);
      case _Pia.Registers.tim1t:
        return this._setTimer(1, value);
    }
  }
  _setTimer(divide, value) {
    this._timerDivide = divide;
    this._timerValue = value;
    this._subTimer = 0;
    this._timerWrapped = false;
  }
  _readIo(address) {
    switch (address & 643) {
      case _Pia.Registers.swcha:
        const port0 = this._config.controllerPort0 === Config.ControllerType.paddles ? (this._paddles[1].getFire().read() ? 0 : 64) | (this._paddles[0].getFire().read() ? 0 : 128) : (this._joystick0.getUp().read() ? 0 : 16) | (this._joystick0.getDown().read() ? 0 : 32) | (this._joystick0.getLeft().read() ? 0 : 64) | (this._joystick0.getRight().read() ? 0 : 128);
        const port1 = this._config.controllerPort1 === Config.ControllerType.paddles ? (this._paddles[3].getFire().read() ? 0 : 4) | (this._paddles[2].getFire().read() ? 0 : 8) : (this._joystick1.getUp().read() ? 0 : 1) | (this._joystick1.getDown().read() ? 0 : 2) | (this._joystick1.getLeft().read() ? 0 : 4) | (this._joystick1.getRight().read() ? 0 : 8);
        return port1 | port0;
      case _Pia.Registers.swchb:
        return (this._controlPanel.getResetButton().read() ? 0 : 1) | (this._controlPanel.getSelectSwitch().read() ? 0 : 2) | (this._controlPanel.getColorSwitch().read() ? 0 : 8) | (this._controlPanel.getDifficultySwitchP0().read() ? 0 : 64) | (this._controlPanel.getDifficultySwitchP1().read() ? 0 : 128);
    }
    return this._bus.getLastDataBusValue();
  }
  _readTimer(address) {
    if (address & 1) {
      const flag = this._interruptFlag;
      return flag & 128;
    } else {
      if (!this._flagSetDuringThisCycle) {
        this._interruptFlag = 0;
        this._timerWrapped = false;
      }
      return this._timerValue;
    }
  }
  _peekTimer(address) {
    return address & 1 ? this._interruptFlag & 128 : this._timerValue;
  }
  _cycleTimer() {
    this._flagSetDuringThisCycle = false;
    if (this._timerWrapped) {
      this._timerValue = this._timerValue + 255 & 255;
    } else if (this._subTimer === 0 && --this._timerValue < 0) {
      this._timerValue = 255;
      this._flagSetDuringThisCycle = true;
      this._interruptFlag = 255;
      this._timerWrapped = true;
    }
    if (++this._subTimer === this._timerDivide) {
      this._subTimer = 0;
    }
  }
};
var checkpointStates2 = /* @__PURE__ */ new WeakMap();
((Pia2) => {
  let Registers;
  ((Registers2) => {
    Registers2[Registers2["swcha"] = 640] = "swcha";
    Registers2[Registers2["swacnt"] = 641] = "swacnt";
    Registers2[Registers2["swchb"] = 642] = "swchb";
    Registers2[Registers2["swncnt"] = 643] = "swncnt";
    Registers2[Registers2["intim"] = 644] = "intim";
    Registers2[Registers2["instat"] = 645] = "instat";
    Registers2[Registers2["tim1t"] = 660] = "tim1t";
    Registers2[Registers2["tim8t"] = 661] = "tim8t";
    Registers2[Registers2["tim64t"] = 662] = "tim64t";
    Registers2[Registers2["t1024t"] = 663] = "t1024t";
  })(Registers = Pia2.Registers || (Pia2.Registers = {}));
  let TrapReason;
  ((TrapReason2) => {
    TrapReason2[TrapReason2["invalidRead"] = 0] = "invalidRead";
    TrapReason2[TrapReason2["invalidWrite"] = 1] = "invalidWrite";
  })(TrapReason = Pia2.TrapReason || (Pia2.TrapReason = {}));
  class TrapPayload {
    constructor(reason, pia, message) {
      this.reason = reason;
      this.pia = pia;
      this.message = message;
    }
  }
  Pia2.TrapPayload = TrapPayload;
})(Pia || (Pia = {}));

// src/vendor/6502ts/upstream/src/tools/AudioOutputBuffer.ts
var AudioOutputBuffer = class {
  constructor(_content, _sampleRate) {
    this._content = _content;
    this._sampleRate = _sampleRate;
  }
  getLength() {
    return this._content.length;
  }
  getContent() {
    return this._content;
  }
  getSampleRate() {
    return this._sampleRate;
  }
  replaceUnderlyingBuffer(buffer) {
    this._content = buffer;
  }
};

// src/vendor/6502ts/upstream/src/tools/base64.ts
var encodingsString = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
var encodings = new Uint8Array(256);
var __init;
((__init3) => {
  let i;
  for (i = 0; i < 256; i++) {
    encodings[i] = 255;
  }
  for (i = 0; i < 64; i++) {
    encodings[encodingsString.charCodeAt(i)] = i;
  }
  encodings["=".charCodeAt(0)] = 0;
})(__init || (__init = {}));
function decodeChar(data, idx) {
  const value = encodings[data.charCodeAt(idx)];
  if (value > 63) {
    throw new Error('invalid base64 character "' + data[idx] + '" at index ' + idx);
  }
  return value;
}
function decodeNibble(data, idx) {
  return (decodeChar(data, idx) << 18) + (decodeChar(data, idx + 1) << 12) + (decodeChar(data, idx + 2) << 6) + decodeChar(data, idx + 3);
}
function getPadding(data) {
  let padding = 0, idx = data.length - 1;
  while (idx >= 0 && data[idx--] === "=") {
    padding++;
  }
  return padding;
}
function decode(data) {
  if (data.length % 4 !== 0) {
    throw new Error("invalid base64 data --- char count mismatch");
  }
  const nibbles = data.length / 4, decodedSize = nibbles * 3 - getPadding(data), decoded = new Uint8Array(decodedSize);
  let idx = 0;
  for (let i = 0; i < nibbles; i++) {
    const nibble = decodeNibble(data, i * 4);
    for (let j = 0; j < 3 && idx < decodedSize; j++) {
      decoded[idx++] = nibble >>> 8 * (2 - j) & 255;
    }
  }
  return decoded;
}

// src/vendor/6502ts/upstream/src/machine/stella/tia/ToneGenerator.ts
var FREQUENCY_DIVISIORS = decode("AQEPAQEBAQEBAQEBAwMDAQ==");
var POLY0 = new Int8Array([1]);
var POLY1 = new Int8Array([1, 1]);
var POLY2 = new Int8Array([16, 15]);
var POLY4 = decode("AQICAQEBBAM=");
var POLY5 = decode("AQIBAQICBQQCAQMBAQEBBA==");
var POLY9 = decode(
  "AQQBAwIEAQIDAgEBAQEBAQIEAgEEAQECAgEDAgEDAQEBBAEBAQECAQECBgECAgECAQIBAQIBBgIBAgIBAQEBAgICAgcCAwICAQEBAwIBAQIBAQcBAQMBAQIDAwEBAQICAQECAgQDBQEDAQEFAgEBAQIBAgEDAQIFAQECAQEBBQEBAQEBAQEBBgEBAQIBAQEBBAIBAQMBAwYDAgMBAQIBAgQBAQEDAQEBAQMBAgEEAgIDBAEBBAECAQICAgEBBAMBBAQJBQQBBQMBAQMCAgIBBQECAQEBAgMBAgEBAwQCBQICAQIDAQEBAQECAQMDAwIBAgEBAQEBAwMBAgIDAQMBCA=="
);
var POLY68 = decode("BQYEBQoFAwcECgYDBgQJBg==");
var POLY465 = decode(
  "AgMCAQQBBgoCBAIBAQQFCQMDBAEBAQgFBQUEAQEBCAQCCAMDAQEHBAIHBQEDAQcEAQQIAgEDBAcBAwcDAgEGBgICBAUDAgYGAQMDAgUDBwMEAwICAgUJAwEFAwECAgsFAQUDAQECDAUBAgUCAQEMBgECBQECAQoGAwICBAECBgo="
);
var POLYS = [
  POLY0,
  POLY4,
  POLY4,
  POLY465,
  POLY1,
  POLY1,
  POLY2,
  POLY5,
  POLY9,
  POLY5,
  POLY2,
  POLY0,
  POLY1,
  POLY1,
  POLY2,
  POLY68
];
var ToneGenerator = class {
  constructor(_config) {
    this._config = _config;
  }
  setConfig(config) {
    this._config = config;
  }
  getKey(tone, frequency) {
    if (POLYS[tone] === POLY1 && FREQUENCY_DIVISIORS[tone] * (frequency + 1) === 1) {
      return 0;
    }
    return tone << 5 | frequency;
  }
  getBuffer(key) {
    const tone = key >>> 5 & 15, frequency = key & 31;
    const poly = POLYS[tone];
    let length = 0;
    for (let i = 0; i < poly.length; i++) {
      length += poly[i];
    }
    length = length * FREQUENCY_DIVISIORS[tone] * (frequency + 1);
    const content = new Float32Array(length);
    const sampleRate = Config.getClockHz(this._config) / 114;
    let f = 0;
    let count = 0;
    let offset = 0;
    let state = true;
    for (let i = 0; i < length; i++) {
      f++;
      if (f === FREQUENCY_DIVISIORS[tone] * (frequency + 1)) {
        f = 0;
        count++;
        if (count === poly[offset]) {
          offset++;
          count = 0;
          if (poly.length === offset) {
            offset = 0;
          }
        }
        state = !(offset & 1);
      }
      content[i] = state ? 1 : -1;
    }
    return new AudioOutputBuffer(content, sampleRate);
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/WaveformAudio.ts
var WaveformAudio = class {
  constructor(_config) {
    this._config = _config;
    this.bufferChanged = new Event();
    this.volumeChanged = new Event();
    this.stop = new Event();
    this._volume = -1;
    this._tone = -1;
    this._frequency = -1;
    this._active = false;
    this._toneGenerator = null;
    this._toneGenerator = new ToneGenerator(this._config);
    this.reset();
  }
  reset() {
    this._volume = -1;
    this._tone = -1;
    this._frequency = -1;
  }
  audc(value) {
    value &= 15;
    if (value === this._tone) {
      return;
    }
    this._tone = value;
    this._dispatchBufferChanged();
  }
  audf(value) {
    value &= 31;
    if (value === this._frequency) {
      return;
    }
    this._frequency = value;
    this._dispatchBufferChanged();
  }
  audv(value) {
    value &= 15;
    if (value === this._volume) {
      return;
    }
    this._volume = value / 15;
    this.volumeChanged.dispatch(this._volume);
  }
  setActive(active) {
    this._active = active;
    if (active) {
      this._dispatchBufferChanged();
    } else {
      this.stop.dispatch(void 0);
    }
  }
  getVolume() {
    return this._volume >= 0 ? this._volume : 0;
  }
  getBuffer(key) {
    return this._toneGenerator.getBuffer(key);
  }
  _getKey() {
    return this._toneGenerator.getKey(this._tone, this._frequency);
  }
  _dispatchBufferChanged() {
    if (this._active && this.bufferChanged.hasHandlers) {
      this.bufferChanged.dispatch(this._getKey());
    }
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/PCMChannel.ts
var PCMChannelCheckpoint = class {
};
var channelCheckpoints = /* @__PURE__ */ new WeakMap();
var PCMChannel = class {
  constructor() {
    this._audv = 0;
    this._audc = 0;
    this._audf = 0;
    this._clkEnable = false;
    this._noiseFeedback = false;
    this._noiseCounterBit4 = false;
    this._pulseCounterHold = false;
    this._divCounter = 0;
    this._noiseCounter = 0;
    this._pulseCounter = 0;
    this._latestCheckpoint = null;
    this.reset();
  }
  captureCheckpoint() {
    const handle = Object.freeze(new PCMChannelCheckpoint());
    channelCheckpoints.set(handle, {
      owner: this,
      audv: this._audv,
      audc: this._audc,
      audf: this._audf,
      clkEnable: this._clkEnable,
      noiseFeedback: this._noiseFeedback,
      noiseCounterBit4: this._noiseCounterBit4,
      pulseCounterHold: this._pulseCounterHold,
      divCounter: this._divCounter,
      noiseCounter: this._noiseCounter,
      pulseCounter: this._pulseCounter
    });
    this._latestCheckpoint = handle;
    return handle;
  }
  // Returns true if the handle is the latest checkpoint of this very instance.
  isRestorableCheckpoint(handle) {
    return handle instanceof PCMChannelCheckpoint && handle === this._latestCheckpoint && channelCheckpoints.get(handle)?.owner === this;
  }
  restoreCheckpoint(handle) {
    if (!this.isRestorableCheckpoint(handle)) {
      throw new Error("PCMChannel: invalid or stale checkpoint");
    }
    const s = channelCheckpoints.get(handle);
    this._audv = s.audv;
    this._audc = s.audc;
    this._audf = s.audf;
    this._clkEnable = s.clkEnable;
    this._noiseFeedback = s.noiseFeedback;
    this._noiseCounterBit4 = s.noiseCounterBit4;
    this._pulseCounterHold = s.pulseCounterHold;
    this._divCounter = s.divCounter;
    this._noiseCounter = s.noiseCounter;
    this._pulseCounter = s.pulseCounter;
  }
  reset() {
    this._audc = this._audf = this._audv = 0;
    this._clkEnable = false;
    this._noiseFeedback = false;
    this._noiseCounterBit4 = false;
    this._pulseCounterHold = false;
    this._divCounter = 0;
    this._noiseCounter = 0;
    this._pulseCounter = 0;
  }
  phase0() {
    if (this._clkEnable) {
      this._noiseCounterBit4 = !!(this._noiseCounter & 1);
      switch (this._audc & 3) {
        case 0:
        case 1:
          this._pulseCounterHold = false;
          break;
        case 2:
          this._pulseCounterHold = (this._noiseCounter & 30) !== 2;
          break;
        case 3:
          this._pulseCounterHold = !this._noiseCounterBit4;
          break;
      }
      switch (this._audc & 3) {
        case 0:
          this._noiseFeedback = !!((this._pulseCounter ^ this._noiseCounter) & 1) || !(this._noiseCounter !== 0 || this._pulseCounter !== 10) || !(this._audc & 12);
          break;
        default:
          this._noiseFeedback = !!((this._noiseCounter & 4 ? 1 : 0) ^ this._noiseCounter & 1) || this._noiseCounter === 0;
          break;
      }
    }
    this._clkEnable = this._divCounter === this._audf;
    if (this._divCounter === this._audf || this._divCounter === 31) {
      this._divCounter = 0;
    } else {
      this._divCounter++;
    }
  }
  phase1() {
    let pulseFeedback = false;
    if (this._clkEnable) {
      switch (this._audc >>> 2) {
        case 0:
          pulseFeedback = !!((this._pulseCounter & 2 ? 1 : 0) ^ this._pulseCounter & 1) && this._pulseCounter !== 10 && !!(this._audc & 3);
          break;
        case 1:
          pulseFeedback = !(this._pulseCounter & 8);
          break;
        case 2:
          pulseFeedback = !this._noiseCounterBit4;
          break;
        case 3:
          pulseFeedback = !(!!(this._pulseCounter & 2) || !(this._pulseCounter & 14));
          break;
      }
      this._noiseCounter >>>= 1;
      if (this._noiseFeedback) {
        this._noiseCounter |= 16;
      }
      if (!this._pulseCounterHold) {
        this._pulseCounter = ~(this._pulseCounter >>> 1) & 7;
        if (pulseFeedback) {
          this._pulseCounter |= 8;
        }
      }
    }
    return (this._pulseCounter & 1) * this._audv;
  }
  audc(value) {
    this._audc = value & 15;
  }
  audf(value) {
    this._audf = value & 31;
  }
  audv(value) {
    this._audv = value & 15;
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/PCMAudio.ts
var R_MAX = 30;
var R = 1;
var VOL_MAX = 30;
var mixingTable = new Float32Array(VOL_MAX + 1);
var __init2;
((__init3) => {
  for (let vol = 0; vol <= VOL_MAX; vol++) {
    mixingTable[vol] = vol / VOL_MAX * (R_MAX + R * VOL_MAX) / (R_MAX + R * vol);
  }
})(__init2 || (__init2 = {}));
var PCMAudioCheckpoint = class {
};
var pcmCheckpoints = /* @__PURE__ */ new WeakMap();
var PCMAudio = class {
  constructor(_config) {
    this._config = _config;
    this.newFrame = new Event();
    this.togglePause = new Event();
    this._currentOutputBuffer = null;
    this._bufferIndex = 0;
    this._sampleRate = 0;
    this._counter = 0;
    this._isActive = false;
    this._channel0 = new PCMChannel();
    this._channel1 = new PCMChannel();
    this._latestCheckpoint = null;
    this._sampleRate = (this._config.tvMode === Config.TvMode.ntsc ? 60 * 262 : 50 * 312) * 2;
    this._frameSize = (this._config.tvMode === Config.TvMode.ntsc ? 262 : 312) * 4;
    this.reset();
  }
  getChannels() {
    return [
      {
        audv: (value) => this._channel0.audv(value),
        audc: (value) => this._channel0.audc(value),
        audf: (value) => this._channel0.audf(value),
        reset: () => this.reset(),
        setActive: (active) => this.setActive(active)
      },
      {
        audv: (value) => this._channel1.audv(value),
        audc: (value) => this._channel1.audc(value),
        audf: (value) => this._channel1.audf(value),
        reset: () => void 0,
        setActive: () => void 0
      }
    ];
  }
  reset() {
    this._bufferIndex = 0;
    this._counter = 0;
    this._channel0.reset();
    this._channel1.reset();
  }
  tick() {
    switch (this._counter) {
      case 9:
      case 81:
        this._channel0.phase0();
        this._channel1.phase0();
        break;
      case 37:
      case 149:
        this._currentOutputBuffer.getContent()[this._bufferIndex++] = mixingTable[this._channel0.phase1() + this._channel1.phase1()];
        if (this._bufferIndex === this._currentOutputBuffer.getLength()) {
          this._dispatchBuffer();
        }
        break;
    }
    if (++this._counter === 228) {
      this._counter = 0;
    }
  }
  isPaused() {
    return !this._isActive;
  }
  setActive(isActive) {
    if (isActive === this._isActive) {
      return;
    }
    this._isActive = isActive;
    this.togglePause.dispatch(!isActive);
  }
  getSampleRate() {
    return this._sampleRate;
  }
  getFrameSize() {
    return this._frameSize;
  }
  // Captures the complete PCM state of this instance. Only the latest handle remains
  // restorable. The handle is opaque and cannot be serialized or built externally.
  captureCheckpoint() {
    const buffer = this._currentOutputBuffer;
    const index = this._bufferIndex;
    let samples = null;
    let bufferLength = -1;
    if (buffer) {
      const content = buffer.getContent();
      bufferLength = buffer.getLength();
      samples = new Float32Array(index);
      for (let i = 0; i < index; i++) {
        samples[i] = content[i];
      }
    }
    const handle = Object.freeze(new PCMAudioCheckpoint());
    pcmCheckpoints.set(handle, {
      owner: this,
      counter: this._counter,
      bufferIndex: index,
      isActive: this._isActive,
      bufferLength,
      samples,
      channel0: this._channel0.captureCheckpoint(),
      channel1: this._channel1.captureCheckpoint()
    });
    this._latestCheckpoint = handle;
    return handle;
  }
  // Restores a checkpoint captured by this same instance. Does not dispatch events,
  // does not emit audio, and leaves factory, subscribers and identity untouched.
  // All validation and any buffer allocation happen before state is modified.
  restoreCheckpoint(handle) {
    if (!(handle instanceof PCMAudioCheckpoint) || handle !== this._latestCheckpoint) {
      throw new Error("PCMAudio: invalid or stale checkpoint");
    }
    const s = pcmCheckpoints.get(handle);
    if (!s || s.owner !== this || !this._channel0.isRestorableCheckpoint(s.channel0) || !this._channel1.isRestorableCheckpoint(s.channel1)) {
      throw new Error("PCMAudio: invalid or stale checkpoint");
    }
    let target = this._currentOutputBuffer;
    if (s.samples) {
      if (!target || target.getLength() !== s.bufferLength) {
        target = this._bufferFactory ? this._bufferFactory() : null;
      }
      if (!target || target.getLength() !== s.bufferLength || s.bufferIndex !== s.samples.length || s.samples.length > s.bufferLength || target.getContent().length < s.samples.length) {
        throw new Error("PCMAudio: cannot restore checkpoint, no compatible output buffer");
      }
    }
    if (s.samples) {
      const content = target.getContent();
      for (let i = 0; i < s.samples.length; i++) {
        content[i] = s.samples[i];
      }
      this._currentOutputBuffer = target;
    }
    this._bufferIndex = s.bufferIndex;
    this._counter = s.counter;
    this._isActive = s.isActive;
    this._channel0.restoreCheckpoint(s.channel0);
    this._channel1.restoreCheckpoint(s.channel1);
  }
  setFrameBufferFactory(factory) {
    this._bufferFactory = factory;
    if (!this._currentOutputBuffer && factory) {
      this._currentOutputBuffer = factory();
      this._bufferIndex = 0;
    }
  }
  _dispatchBuffer() {
    this.newFrame.dispatch(this._currentOutputBuffer);
    this._currentOutputBuffer = this._bufferFactory ? this._bufferFactory() : null;
    this._bufferIndex = 0;
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/drawCounterDecodes.ts
var decodes0 = new Uint8Array(160);
var decodes1 = new Uint8Array(160);
var decodes2 = new Uint8Array(160);
var decodes3 = new Uint8Array(160);
var decodes4 = new Uint8Array(160);
var decodes6 = new Uint8Array(160);
var decodesMissile = [
  decodes0,
  decodes1,
  decodes2,
  decodes3,
  decodes4,
  decodes0,
  decodes6,
  decodes0
];
var decodesPlayer = [
  decodes0,
  decodes1,
  decodes2,
  decodes3,
  decodes4,
  decodes0,
  decodes6,
  decodes0
];
[decodes0, decodes1, decodes2, decodes3, decodes4, decodes6].forEach((decodes) => {
  for (let i = 0; i < 160; i++) {
    decodes[i] = 0;
  }
  decodes[156] = 1;
});
decodes1[12] = 1;
decodes2[28] = 1;
decodes3[12] = decodes3[28] = 1;
decodes4[60] = 1;
decodes6[28] = decodes6[60] = 1;

// src/vendor/6502ts/upstream/src/machine/stella/tia/Missile.ts
var MissileCheckpoint = class {
  constructor(owner, color, collision, enabled, enam, resmp, hmmClocks, counter, moving, width, effectiveWidth, lastMovementTick, rendering, renderCounter, decodes) {
    this.owner = owner;
    this.color = color;
    this.collision = collision;
    this.enabled = enabled;
    this.enam = enam;
    this.resmp = resmp;
    this.hmmClocks = hmmClocks;
    this.counter = counter;
    this.moving = moving;
    this.width = width;
    this.effectiveWidth = effectiveWidth;
    this.lastMovementTick = lastMovementTick;
    this.rendering = rendering;
    this.renderCounter = renderCounter;
    this.decodes = decodes;
  }
};
var Missile = class {
  constructor(_collisionMask, _flushLineCache) {
    this._collisionMask = _collisionMask;
    this._flushLineCache = _flushLineCache;
    this.color = 4294967295;
    this.collision = 0;
    this._enabled = false;
    this._enam = false;
    this._resmp = -1;
    this._hmmClocks = 0;
    this._counter = 0;
    this._moving = false;
    this._width = 1;
    this._effectiveWidth = 0;
    this._lastMovementTick = 0;
    this._rendering = false;
    this._renderCounter = -4 /* renderCounterOffset */;
    this._widths = new Uint8Array([1, 2, 4, 8]);
    this._latestCheckpoint = null;
    this.reset();
  }
  reset() {
    this.color = 4294967295;
    this._width = 1;
    this._enabled = false;
    this._counter = 0;
    this._rendering = false;
    this._renderCounter = -4 /* renderCounterOffset */;
    this._moving = false;
    this._hmmClocks = 0;
    this._decodes = decodesMissile[0];
    this._resmp = 0;
    this._enam = false;
    this._effectiveWidth = 0;
    this._lastMovementTick = 0;
  }
  enam(value) {
    const enam = (value & 2) > 0, enabled = enam && this._resmp === 0;
    if (enam !== this._enam || enabled !== this._enabled) {
      this._flushLineCache();
    }
    this._enam = enam;
    this._enabled = enabled;
  }
  hmm(value) {
    this._hmmClocks = value >>> 4 ^ 8;
  }
  resm(counter, hblank) {
    this._counter = counter;
    if (this._rendering) {
      if (this._renderCounter < 0) {
        this._renderCounter = -4 /* renderCounterOffset */ + (counter - 157);
      } else {
        switch (this._width) {
          case 8:
            this._renderCounter = counter - 157 + (this._renderCounter >= 4 ? 4 : 0);
            break;
          case 4:
            this._renderCounter = counter - 157;
            break;
          case 2:
            if (hblank) {
              this._rendering = this._renderCounter > 1;
            } else if (this._renderCounter === 0) {
              this._renderCounter++;
            }
            break;
          default:
            if (hblank) {
              this._rendering = this._renderCounter > 0;
            }
            break;
        }
      }
    }
  }
  resmp(value, player) {
    const resmp = value & 2;
    if (resmp === this._resmp) {
      return;
    }
    this._flushLineCache();
    this._resmp = resmp;
    if (resmp) {
      this._enabled = false;
    } else {
      this._enabled = this._enam;
      this._counter = player.getRespClock();
    }
  }
  nusiz(value) {
    this._width = this._widths[(value & 48) >>> 4];
    this._decodes = decodesMissile[value & 7];
    if (this._rendering && this._renderCounter >= this._width) {
      this._rendering = false;
    }
  }
  startMovement() {
    this._moving = true;
  }
  movementTick(clock, apply) {
    this._lastMovementTick = this._counter;
    if (clock === this._hmmClocks) {
      this._moving = false;
    }
    if (this._moving && apply) {
      this.tick(false);
    }
    return this._moving;
  }
  tick(isReceivingHclock) {
    this.collision = this._rendering && this._renderCounter >= 0 && this._enabled ? 0 : this._collisionMask;
    const starfieldEffect = this._moving && isReceivingHclock;
    if (this._decodes[this._counter] && !this._resmp) {
      const starfieldDelta = (this._counter - this._lastMovementTick + 160) % 4;
      this._rendering = true;
      this._renderCounter = -4 /* renderCounterOffset */;
      if (starfieldEffect && starfieldDelta === 3 && this._width < 4) {
        this._renderCounter++;
      }
      switch (starfieldDelta) {
        case 3:
          this._effectiveWidth = this._width === 1 ? 2 : this._width;
          break;
        case 2:
          this._effectiveWidth = 0;
          break;
        default:
          this._effectiveWidth = this._width;
          break;
      }
    } else if (this._rendering && ++this._renderCounter >= (starfieldEffect ? this._effectiveWidth : this._width)) {
      this._rendering = false;
    }
    if (++this._counter >= 160) {
      this._counter = 0;
    }
  }
  getPixel(colorIn) {
    return this.collision ? colorIn : this.color;
  }
  setColor(color) {
    if (color !== this.color && this._enabled) {
      this._flushLineCache();
    }
    this.color = color;
  }
  captureCheckpoint() {
    const checkpoint = new MissileCheckpoint(
      this,
      this.color,
      this.collision,
      this._enabled,
      this._enam,
      this._resmp,
      this._hmmClocks,
      this._counter,
      this._moving,
      this._width,
      this._effectiveWidth,
      this._lastMovementTick,
      this._rendering,
      this._renderCounter,
      this._decodes
    );
    this._latestCheckpoint = checkpoint;
    return checkpoint;
  }
  restoreCheckpoint(handle) {
    if (!(handle instanceof MissileCheckpoint) || handle.owner !== this || handle !== this._latestCheckpoint) {
      throw new Error("Missile: checkpoint is invalid, foreign or superseded");
    }
    const checkpoint = handle;
    this.color = checkpoint.color;
    this.collision = checkpoint.collision;
    this._enabled = checkpoint.enabled;
    this._enam = checkpoint.enam;
    this._resmp = checkpoint.resmp;
    this._hmmClocks = checkpoint.hmmClocks;
    this._counter = checkpoint.counter;
    this._moving = checkpoint.moving;
    this._width = checkpoint.width;
    this._effectiveWidth = checkpoint.effectiveWidth;
    this._lastMovementTick = checkpoint.lastMovementTick;
    this._rendering = checkpoint.rendering;
    this._renderCounter = checkpoint.renderCounter;
    this._decodes = checkpoint.decodes;
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/Playfield.ts
var PlayfieldCheckpoint = class {
  constructor(owner, collision, colorLeft, colorRight, color, colorP0, colorP1, colorMode, pattern, refp, reflected, pf0, pf1, pf2, x) {
    this.owner = owner;
    this.collision = collision;
    this.colorLeft = colorLeft;
    this.colorRight = colorRight;
    this.color = color;
    this.colorP0 = colorP0;
    this.colorP1 = colorP1;
    this.colorMode = colorMode;
    this.pattern = pattern;
    this.refp = refp;
    this.reflected = reflected;
    this.pf0 = pf0;
    this.pf1 = pf1;
    this.pf2 = pf2;
    this.x = x;
  }
};
var Playfield = class {
  constructor(_collisionMask, _flushLineCache) {
    this._collisionMask = _collisionMask;
    this._flushLineCache = _flushLineCache;
    this.collision = 0;
    this._colorLeft = 0;
    this._colorRight = 0;
    this._color = 0;
    this._colorP0 = 0;
    this._colorP1 = 0;
    this._colorMode = 0 /* normal */;
    this._pattern = 0;
    this._refp = false;
    this._reflected = false;
    this._pf0 = 0;
    this._pf1 = 0;
    this._pf2 = 0;
    this._x = 0;
    this._latestCheckpoint = null;
    this.reset();
  }
  reset() {
    this._pattern = 0;
    this._reflected = false;
    this._refp = false;
    this._pf0 = 0;
    this._pf1 = 0;
    this._pf2 = 0;
    this._color = 0;
    this._colorP0 = 0;
    this._colorP1 = 0;
    this._colorMode = 0 /* normal */;
    this._applyColors();
  }
  pf0(value) {
    if (this._pf0 === value >>> 4) {
      return;
    }
    this._flushLineCache();
    this._pf0 = value >>> 4;
    this._pattern = this._pattern & 1048560 | this._pf0;
  }
  pf1(value) {
    if (this._pf1 === value) {
      return;
    }
    this._flushLineCache();
    this._pf1 = value;
    this._pattern = this._pattern & 1044495 | (value & 128) >>> 3 | (value & 64) >>> 1 | (value & 32) << 1 | (value & 16) << 3 | (value & 8) << 5 | (value & 4) << 7 | (value & 2) << 9 | (value & 1) << 11;
  }
  pf2(value) {
    if (this._pf2 === value) {
      return;
    }
    this._flushLineCache();
    this._pf2 = value;
    this._pattern = this._pattern & 4095 | (value & 255) << 12;
  }
  ctrlpf(value) {
    const reflected = (value & 1) > 0, colorMode = (value & 6) === 2 ? 1 /* score */ : 0 /* normal */;
    if (reflected === this._reflected && colorMode === this._colorMode) {
      return;
    }
    this._flushLineCache();
    this._reflected = reflected;
    this._colorMode = colorMode;
    this._applyColors();
  }
  setColor(color) {
    if (color !== this._color && this._colorMode === 0 /* normal */) {
      this._flushLineCache();
    }
    this._color = color;
    this._applyColors();
  }
  setColorP0(color) {
    if (color !== this._colorP0 && this._colorMode === 1 /* score */) {
      this._flushLineCache();
    }
    this._colorP0 = color;
    this._applyColors();
  }
  setColorP1(color) {
    if (color !== this._colorP1 && this._colorMode === 1 /* score */) {
      this._flushLineCache();
    }
    this._colorP1 = color;
    this._applyColors();
  }
  tick(x) {
    this._x = x;
    if (x === 80 || x === 0) {
      this._refp = this._reflected;
    }
    if (x & 3) {
      return;
    }
    let currentPixel;
    if (this._pattern === 0) {
      currentPixel = 0;
    } else if (x < 80) {
      currentPixel = this._pattern & 1 << (x >>> 2);
    } else if (this._refp) {
      currentPixel = this._pattern & 1 << 39 - (x >>> 2);
    } else {
      currentPixel = this._pattern & 1 << (x >>> 2) - 20;
    }
    this.collision = currentPixel ? 0 : this._collisionMask;
  }
  getPixel(colorIn) {
    if (!this.collision) {
      return this._x < 80 ? this._colorLeft : this._colorRight;
    }
    return colorIn;
  }
  captureCheckpoint() {
    const checkpoint = new PlayfieldCheckpoint(
      this,
      this.collision,
      this._colorLeft,
      this._colorRight,
      this._color,
      this._colorP0,
      this._colorP1,
      this._colorMode,
      this._pattern,
      this._refp,
      this._reflected,
      this._pf0,
      this._pf1,
      this._pf2,
      this._x
    );
    this._latestCheckpoint = checkpoint;
    return checkpoint;
  }
  restoreCheckpoint(handle) {
    if (!(handle instanceof PlayfieldCheckpoint) || handle.owner !== this || handle !== this._latestCheckpoint) {
      throw new Error("Playfield: checkpoint is invalid, foreign or superseded");
    }
    const checkpoint = handle;
    this.collision = checkpoint.collision;
    this._colorLeft = checkpoint.colorLeft;
    this._colorRight = checkpoint.colorRight;
    this._color = checkpoint.color;
    this._colorP0 = checkpoint.colorP0;
    this._colorP1 = checkpoint.colorP1;
    this._colorMode = checkpoint.colorMode;
    this._pattern = checkpoint.pattern;
    this._refp = checkpoint.refp;
    this._reflected = checkpoint.reflected;
    this._pf0 = checkpoint.pf0;
    this._pf1 = checkpoint.pf1;
    this._pf2 = checkpoint.pf2;
    this._x = checkpoint.x;
  }
  _applyColors() {
    switch (this._colorMode) {
      case 0 /* normal */:
        this._colorLeft = this._colorRight = this._color;
        break;
      case 1 /* score */:
        this._colorLeft = this._colorP0;
        this._colorRight = this._colorP1;
        break;
    }
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/Player.ts
var PlayerCheckpoint = class {
  constructor(owner, color, collision, hmmClocks, counter, moving, divider, dividerPending, dividerChangeCounter, sampleCounter, rendering, renderCounter, renderCounterTripPoint, decodes, patternNew, patternOld, pattern, reflected, delaying) {
    this.owner = owner;
    this.color = color;
    this.collision = collision;
    this.hmmClocks = hmmClocks;
    this.counter = counter;
    this.moving = moving;
    this.divider = divider;
    this.dividerPending = dividerPending;
    this.dividerChangeCounter = dividerChangeCounter;
    this.sampleCounter = sampleCounter;
    this.rendering = rendering;
    this.renderCounter = renderCounter;
    this.renderCounterTripPoint = renderCounterTripPoint;
    this.decodes = decodes;
    this.patternNew = patternNew;
    this.patternOld = patternOld;
    this.pattern = pattern;
    this.reflected = reflected;
    this.delaying = delaying;
  }
};
var Player = class {
  constructor(_collisionMask, _flushLineCache) {
    this._collisionMask = _collisionMask;
    this._flushLineCache = _flushLineCache;
    this.color = 4294967295;
    this.collision = 0;
    this._hmmClocks = 0;
    this._counter = 0;
    this._moving = false;
    this._divider = 1;
    this._dividerPending = 1;
    this._dividerChangeCounter = -1;
    this._sampleCounter = 0;
    this._rendering = false;
    this._renderCounter = -5 /* renderCounterOffset */;
    this._renderCounterTripPoint = 0;
    this._patternNew = 0;
    this._patternOld = 0;
    this._pattern = 0;
    this._reflected = false;
    this._delaying = false;
    this._latestCheckpoint = null;
    this.reset();
  }
  reset() {
    this.color = 4294967295;
    this.collision = 0;
    this._hmmClocks = 0;
    this._counter = 0;
    this._moving = false;
    this._rendering = false;
    this._renderCounter = -5 /* renderCounterOffset */;
    this._decodes = decodesPlayer[0];
    this._patternNew = 0;
    this._patternOld = 0;
    this._pattern = 0;
    this._reflected = false;
    this._delaying = false;
    this._sampleCounter = 0;
    this._dividerPending = 0;
    this._dividerChangeCounter = -1;
    this._setDivider(1);
  }
  grp(pattern) {
    if (pattern === this._patternNew) {
      return;
    }
    this._patternNew = pattern;
    if (!this._delaying) {
      this._flushLineCache();
      this._updatePattern();
    }
  }
  hmp(value) {
    this._hmmClocks = value >>> 4 ^ 8;
  }
  nusiz(value, hblank) {
    const masked = value & 7;
    switch (masked) {
      case 5:
        this._dividerPending = 2;
        break;
      case 7:
        this._dividerPending = 4;
        break;
      default:
        this._dividerPending = 1;
    }
    const oldDecodes = this._decodes;
    this._decodes = decodesPlayer[masked];
    if (this._decodes !== oldDecodes && this._rendering && this._renderCounter - -5 /* renderCounterOffset */ < 2 && !this._decodes[(this._counter - this._renderCounter + -5 /* renderCounterOffset */ + 159) % 160]) {
      this._rendering = false;
    }
    if (this._dividerPending === this._divider) {
      return;
    }
    if (!this._rendering) {
      this._setDivider(this._dividerPending);
      return;
    }
    const delta = this._renderCounter - -5 /* renderCounterOffset */;
    switch (this._divider << 4 | this._dividerPending) {
      case 18:
      case 20:
        if (hblank) {
          if (delta < 4) {
            this._setDivider(this._dividerPending);
          } else {
            this._dividerChangeCounter = delta < 5 ? 1 : 0;
          }
        } else {
          if (delta < 3) {
            this._setDivider(this._dividerPending);
          } else {
            this._dividerChangeCounter = 1;
          }
        }
        break;
      case 33:
      case 65:
        if (delta < (hblank ? 4 : 3)) {
          this._setDivider(this._dividerPending);
        } else if (delta < (hblank ? 6 : 5)) {
          this._setDivider(this._dividerPending);
          this._renderCounter--;
        } else {
          this._dividerChangeCounter = hblank ? 0 : 1;
        }
        break;
      case 66:
      case 36:
        if (this._renderCounter < 1 || hblank && this._renderCounter % this._divider === 1) {
          this._setDivider(this._dividerPending);
        } else {
          this._dividerChangeCounter = this._divider - (this._renderCounter - 1) % this._divider;
        }
        break;
      default:
        throw new Error("cannot happen");
    }
  }
  resp(counter) {
    this._counter = counter;
    if (this._rendering && this._renderCounter - -5 /* renderCounterOffset */ < 4) {
      this._renderCounter = -5 /* renderCounterOffset */ + (counter - 157);
    }
  }
  refp(value) {
    const oldReflected = this._reflected;
    this._reflected = (value & 8) > 0;
    if (this._reflected !== oldReflected) {
      this._flushLineCache();
      this._updatePattern();
    }
  }
  vdelp(value) {
    const oldDelaying = this._delaying;
    this._delaying = (value & 1) > 0;
    if (this._delaying !== oldDelaying) {
      this._flushLineCache();
      this._updatePattern();
    }
  }
  startMovement() {
    this._moving = true;
  }
  movementTick(clock, apply) {
    if (clock === this._hmmClocks) {
      this._moving = false;
    }
    if (this._moving && apply) {
      this.tick();
    }
    return this._moving;
  }
  tick() {
    this.collision = this._rendering && this._renderCounter >= this._renderCounterTripPoint && this._pattern & 1 << this._sampleCounter ? 0 : this._collisionMask;
    if (this._decodes[this._counter]) {
      this._rendering = true;
      this._renderCounter = -5 /* renderCounterOffset */;
      this._sampleCounter = 0;
    } else if (this._rendering) {
      this._renderCounter++;
      switch (this._divider) {
        case 1:
          if (this._renderCounter > 0) {
            this._sampleCounter++;
          }
          if (this._renderCounter >= 0 && this._dividerChangeCounter >= 0 && this._dividerChangeCounter-- === 0) {
            this._setDivider(this._dividerPending);
          }
          break;
        default:
          if (this._renderCounter > 1 && (this._renderCounter - 1) % this._divider === 0) {
            this._sampleCounter++;
          }
          if (this._renderCounter > 0 && this._dividerChangeCounter >= 0 && this._dividerChangeCounter-- === 0) {
            this._setDivider(this._dividerPending);
          }
          break;
      }
      if (this._sampleCounter > 7) {
        this._rendering = false;
      }
    }
    if (++this._counter >= 160) {
      this._counter = 0;
    }
  }
  getPixel(colorIn) {
    return this.collision ? colorIn : this.color;
  }
  shufflePatterns() {
    const oldPatternOld = this._patternOld;
    this._patternOld = this._patternNew;
    if (this._delaying && oldPatternOld !== this._patternOld) {
      this._flushLineCache();
      this._updatePattern();
    }
  }
  getRespClock() {
    switch (this._divider) {
      case 1:
        return (this._counter - 5 + 160) % 160;
      case 2:
        return (this._counter - 9 + 160) % 160;
      case 4:
        return (this._counter - 12 + 160) % 160;
      default:
        throw new Error(`cannot happen: invalid divider ${this._divider}`);
    }
  }
  setColor(color) {
    if (color !== this.color && this._pattern) {
      this._flushLineCache();
    }
    this.color = color;
  }
  captureCheckpoint() {
    const checkpoint = new PlayerCheckpoint(
      this,
      this.color,
      this.collision,
      this._hmmClocks,
      this._counter,
      this._moving,
      this._divider,
      this._dividerPending,
      this._dividerChangeCounter,
      this._sampleCounter,
      this._rendering,
      this._renderCounter,
      this._renderCounterTripPoint,
      this._decodes,
      this._patternNew,
      this._patternOld,
      this._pattern,
      this._reflected,
      this._delaying
    );
    this._latestCheckpoint = checkpoint;
    return checkpoint;
  }
  restoreCheckpoint(handle) {
    if (!(handle instanceof PlayerCheckpoint) || handle.owner !== this || handle !== this._latestCheckpoint) {
      throw new Error("Player: checkpoint is invalid, foreign or superseded");
    }
    const checkpoint = handle;
    this.color = checkpoint.color;
    this.collision = checkpoint.collision;
    this._hmmClocks = checkpoint.hmmClocks;
    this._counter = checkpoint.counter;
    this._moving = checkpoint.moving;
    this._divider = checkpoint.divider;
    this._dividerPending = checkpoint.dividerPending;
    this._dividerChangeCounter = checkpoint.dividerChangeCounter;
    this._sampleCounter = checkpoint.sampleCounter;
    this._rendering = checkpoint.rendering;
    this._renderCounter = checkpoint.renderCounter;
    this._renderCounterTripPoint = checkpoint.renderCounterTripPoint;
    this._decodes = checkpoint.decodes;
    this._patternNew = checkpoint.patternNew;
    this._patternOld = checkpoint.patternOld;
    this._pattern = checkpoint.pattern;
    this._reflected = checkpoint.reflected;
    this._delaying = checkpoint.delaying;
  }
  _updatePattern() {
    this._pattern = this._delaying ? this._patternOld : this._patternNew;
    if (!this._reflected) {
      this._pattern = (this._pattern & 1) << 7 | (this._pattern & 2) << 5 | (this._pattern & 4) << 3 | (this._pattern & 8) << 1 | (this._pattern & 16) >>> 1 | (this._pattern & 32) >>> 3 | (this._pattern & 64) >>> 5 | (this._pattern & 128) >>> 7;
    }
  }
  _setDivider(divider) {
    this._divider = divider;
    this._renderCounterTripPoint = divider === 1 ? 0 : 1;
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/Ball.ts
var BallCheckpoint = class {
  constructor(owner, color, collision, enabledOld, enabledNew, enabled, hmmClocks, counter, moving, width, effectiveWidth, lastMovementTick, rendering, renderCounter, delaying) {
    this.owner = owner;
    this.color = color;
    this.collision = collision;
    this.enabledOld = enabledOld;
    this.enabledNew = enabledNew;
    this.enabled = enabled;
    this.hmmClocks = hmmClocks;
    this.counter = counter;
    this.moving = moving;
    this.width = width;
    this.effectiveWidth = effectiveWidth;
    this.lastMovementTick = lastMovementTick;
    this.rendering = rendering;
    this.renderCounter = renderCounter;
    this.delaying = delaying;
  }
};
var Ball = class {
  constructor(_collisionMask, _flushLineCache) {
    this._collisionMask = _collisionMask;
    this._flushLineCache = _flushLineCache;
    this.color = 4294967295;
    this.collision = 0;
    this._enabledOld = false;
    this._enabledNew = false;
    this._enabled = false;
    this._hmmClocks = 0;
    this._counter = 0;
    this._moving = false;
    this._width = 1;
    this._effectiveWidth = 0;
    this._lastMovementTick = 0;
    this._rendering = false;
    this._renderCounter = -4 /* renderCounterOffset */;
    this._widths = new Uint8Array([1, 2, 4, 8]);
    this._delaying = false;
    this._latestCheckpoint = null;
    this.reset();
  }
  reset() {
    this.color = 4294967295;
    this.collision = 0;
    this._width = 1;
    this._enabledOld = false;
    this._enabledNew = false;
    this._enabled = false;
    this._counter = 0;
    this._rendering = false;
    this._renderCounter = -4 /* renderCounterOffset */;
    this._moving = false;
    this._hmmClocks = 0;
    this._delaying = false;
    this._effectiveWidth = 0;
    this._lastMovementTick = 0;
  }
  enabl(value) {
    const enabledNewOldValue = this._enabledNew;
    this._enabledNew = (value & 2) > 0;
    if (enabledNewOldValue !== this._enabledNew && !this._delaying) {
      this._flushLineCache();
      this._updateEnabled();
    }
  }
  hmbl(value) {
    this._hmmClocks = value >>> 4 ^ 8;
  }
  resbl(counter) {
    this._counter = counter;
    this._rendering = true;
    this._renderCounter = -4 /* renderCounterOffset */ + (counter - 157);
  }
  ctrlpf(value) {
    const width = this._widths[(value & 48) >>> 4];
    if (width !== this._width) {
      this._flushLineCache();
    }
    this._width = width;
  }
  vdelbl(value) {
    const oldDelaying = this._delaying;
    this._delaying = (value & 1) > 0;
    if (oldDelaying !== this._delaying) {
      this._flushLineCache();
      this._updateEnabled();
    }
  }
  startMovement() {
    this._moving = true;
  }
  movementTick(clock, apply) {
    this._lastMovementTick = this._counter;
    if (clock === this._hmmClocks) {
      this._moving = false;
    }
    if (this._moving && apply) {
      this.tick(false);
    }
    return this._moving;
  }
  tick(isReceivingHclock) {
    this.collision = this._rendering && this._renderCounter >= 0 && this._enabled ? 0 : this._collisionMask;
    const starfieldEffect = this._moving && isReceivingHclock;
    if (this._counter === 156) {
      const starfieldDelta = (this._counter - this._lastMovementTick + 160) % 4;
      this._rendering = true;
      this._renderCounter = -4 /* renderCounterOffset */;
      if (starfieldEffect && starfieldDelta === 3 && this._width < 4) {
        this._renderCounter++;
      }
      switch (starfieldDelta) {
        case 3:
          this._effectiveWidth = this._width === 1 ? 2 : this._width;
          break;
        case 2:
          this._effectiveWidth = 0;
          break;
        default:
          this._effectiveWidth = this._width;
          break;
      }
    } else if (this._rendering && ++this._renderCounter >= (starfieldEffect ? this._effectiveWidth : this._width)) {
      this._rendering = false;
    }
    if (++this._counter >= 160) {
      this._counter = 0;
    }
  }
  getPixel(colorIn) {
    return this.collision ? colorIn : this.color;
  }
  shuffleStatus() {
    const oldEnabledOld = this._enabledOld;
    this._enabledOld = this._enabledNew;
    if (this._delaying && this._enabledOld !== oldEnabledOld) {
      this._flushLineCache();
      this._updateEnabled();
    }
  }
  setColor(color) {
    if (color !== this.color && this._enabled) {
      this._flushLineCache();
    }
    this.color = color;
  }
  captureCheckpoint() {
    const checkpoint = new BallCheckpoint(
      this,
      this.color,
      this.collision,
      this._enabledOld,
      this._enabledNew,
      this._enabled,
      this._hmmClocks,
      this._counter,
      this._moving,
      this._width,
      this._effectiveWidth,
      this._lastMovementTick,
      this._rendering,
      this._renderCounter,
      this._delaying
    );
    this._latestCheckpoint = checkpoint;
    return checkpoint;
  }
  restoreCheckpoint(handle) {
    if (!(handle instanceof BallCheckpoint) || handle.owner !== this || handle !== this._latestCheckpoint) {
      throw new Error("Ball: checkpoint is invalid, foreign or superseded");
    }
    const checkpoint = handle;
    this.color = checkpoint.color;
    this.collision = checkpoint.collision;
    this._enabledOld = checkpoint.enabledOld;
    this._enabledNew = checkpoint.enabledNew;
    this._enabled = checkpoint.enabled;
    this._hmmClocks = checkpoint.hmmClocks;
    this._counter = checkpoint.counter;
    this._moving = checkpoint.moving;
    this._width = checkpoint.width;
    this._effectiveWidth = checkpoint.effectiveWidth;
    this._lastMovementTick = checkpoint.lastMovementTick;
    this._rendering = checkpoint.rendering;
    this._renderCounter = checkpoint.renderCounter;
    this._delaying = checkpoint.delaying;
  }
  _updateEnabled() {
    this._enabled = this._delaying ? this._enabledOld : this._enabledNew;
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/LatchedInput.ts
var LatchedInput = class {
  constructor(_switch) {
    this._switch = _switch;
    this._modeLatched = false;
    this._latchedValue = 0;
    this._latestCheckpoint = null;
    this.reset();
  }
  reset() {
    this._modeLatched = false;
    this._latchedValue = 0;
  }
  vblank(value) {
    if (value & 64) {
      this._modeLatched = true;
    } else {
      this._modeLatched = false;
      this._latchedValue = 128;
    }
  }
  inpt() {
    let value = this._switch.read() ? 0 : 128;
    if (this._modeLatched) {
      this._latchedValue &= value;
      value = this._latchedValue;
    }
    return value;
  }
  captureCheckpoint() {
    const handle = new LatchedInputCheckpoint(this, this._modeLatched, this._latchedValue);
    this._latestCheckpoint = handle;
    return handle;
  }
  restoreCheckpoint(handle) {
    if (!(handle instanceof LatchedInputCheckpoint) || handle !== this._latestCheckpoint || handle.owner !== this) {
      throw new Error("LatchedInput: invalid or stale checkpoint");
    }
    this._modeLatched = handle.modeLatched;
    this._latchedValue = handle.latchedValue;
  }
};
var LatchedInputCheckpoint = class {
  constructor(owner, modeLatched, latchedValue) {
    this.owner = owner;
    this.modeLatched = modeLatched;
    this.latchedValue = latchedValue;
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/PaddleReader.ts
var C = 68e-9;
var RPOT = 1e6;
var R0 = 1800;
var U = 5;
var LINES_FULL = 380;
var PaddleReader = class {
  constructor(clockFreq, _paddle) {
    this._paddle = _paddle;
    this._uThresh = 0;
    this._u = 0;
    this._dumped = false;
    this._value = 0.5;
    this._timestamp = 0;
    this._latestCheckpoint = null;
    this._cpuTimeProvider = null;
    this._uThresh = U * (1 - Math.exp(-LINES_FULL * 228 / clockFreq / (RPOT + R0) / C));
    this._paddle.valueChanged.addHandler((value) => {
      this._updateValue();
      this._value = value;
    });
    this.reset();
  }
  setCpuTimeProvider(provider) {
    this._cpuTimeProvider = provider;
    this._timestamp = this._cpuTimeProvider();
  }
  reset() {
    this._u = 0;
    this._value = this._paddle.getValue();
    this._dumped = false;
    this._timestamp = this._cpuTimeProvider ? this._cpuTimeProvider() : 0;
  }
  vblank(value) {
    const oldValue = this._dumped;
    if (value & 128) {
      this._dumped = true;
      this._u = 0;
    } else if (oldValue) {
      this._dumped = false;
      this._timestamp = this._cpuTimeProvider();
    }
  }
  inpt() {
    this._updateValue();
    const state = this._dumped ? false : this._u >= this._uThresh;
    return state ? 128 : 0;
  }
  _updateValue() {
    if (this._dumped) {
      return;
    }
    const timestamp = this._cpuTimeProvider();
    this._u = U * (1 - (1 - this._u / U) * Math.exp(-(timestamp - this._timestamp) / (this._value * RPOT + R0) / C));
    this._timestamp = timestamp;
  }
  captureCheckpoint() {
    const handle = new PaddleReaderCheckpoint(
      this,
      this._u,
      this._dumped,
      this._value,
      this._timestamp
    );
    this._latestCheckpoint = handle;
    return handle;
  }
  restoreCheckpoint(handle) {
    if (!(handle instanceof PaddleReaderCheckpoint) || handle !== this._latestCheckpoint || handle.owner !== this) {
      throw new Error("PaddleReader: invalid or stale checkpoint");
    }
    this._u = handle.u;
    this._dumped = handle.dumped;
    this._value = handle.value;
    this._timestamp = handle.timestamp;
  }
};
var PaddleReaderCheckpoint = class {
  constructor(owner, u, dumped, value, timestamp) {
    this.owner = owner;
    this.u = u;
    this.dumped = dumped;
    this.value = value;
    this.timestamp = timestamp;
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/FrameManager.ts
var FrameManager = class {
  constructor(_config) {
    this._config = _config;
    this.newFrame = new Event();
    this.vblank = false;
    this.surfaceBuffer = null;
    this._vblankLines = 0;
    this._kernelLines = 0;
    this._overscanLines = 0;
    this._linesWithoutVsync = 0;
    this._state = 0 /* waitForVsyncStart */;
    this._vsync = false;
    this._lineInState = 0;
    this._surfaceFactory = null;
    this._surface = null;
    this._frameStart = -1;
    this._latestCheckpoint = null;
    switch (this._config.tvMode) {
      case Config.TvMode.ntsc:
        this._vblankLines = 40 /* vblankNTSC */;
        this._kernelLines = 192 /* kernelNTSC */;
        this._overscanLines = 30 /* overscanNTSC */;
        break;
      case Config.TvMode.pal:
      case Config.TvMode.secam:
        this._vblankLines = 48 /* vblankPAL */;
        this._kernelLines = 228 /* kernelPAL */;
        this._overscanLines = 36 /* overscanPAL */;
        break;
      default:
        throw new Error(`invalid tv mode ${this._config.tvMode}`);
    }
    this._frameStart = this._config.frameStart;
    this.reset();
  }
  reset() {
    this.vblank = false;
    this.surfaceBuffer = null;
    this._linesWithoutVsync = 0;
    this._state = 0 /* waitForVsyncStart */;
    this._vsync = false;
    this._lineInState = 0;
    this._surface = null;
  }
  nextLine() {
    if (!this._surfaceFactory) {
      return;
    }
    this._lineInState++;
    switch (this._state) {
      case 0 /* waitForVsyncStart */:
      case 1 /* waitForVsyncEnd */:
        if (++this._linesWithoutVsync > 150 /* maxLinesWithoutVsync */) {
          this._setState(2 /* waitForFrameStart */);
        }
        break;
      case 2 /* waitForFrameStart */:
        if (this._frameStart >= 0) {
          if (this._lineInState > this._frameStart) {
            this._startFrame();
          }
        } else {
          if (this._lineInState >= (this.vblank ? this._vblankLines : this._vblankLines - 10 /* maxUnderscan */)) {
            this._startFrame();
          }
        }
        break;
      case 3 /* frame */:
        if (this._lineInState >= this._kernelLines + 20 /* visibleOverscan */) {
          this._finalizeFrame();
        }
        break;
      case 4 /* overscan */:
        if (this._lineInState >= this._overscanLines - 20 /* visibleOverscan */) {
          this._setState(0 /* waitForVsyncStart */);
        }
        break;
    }
  }
  isRendering() {
    return this._state === 3 /* frame */ && !!this._surface;
  }
  setVblank(vblank) {
    if (this._surfaceFactory) {
      this.vblank = vblank;
    }
  }
  setVsync(vsync) {
    if (!this._surfaceFactory || vsync === this._vsync) {
      return;
    }
    this._vsync = vsync;
    switch (this._state) {
      case 0 /* waitForVsyncStart */:
        this._linesWithoutVsync = 0;
      case 2 /* waitForFrameStart */:
      case 4 /* overscan */:
        if (vsync) {
          this._setState(1 /* waitForVsyncEnd */);
        }
        break;
      case 1 /* waitForVsyncEnd */:
        if (!vsync) {
          this._setState(2 /* waitForFrameStart */);
        }
        break;
      case 3 /* frame */:
        if (vsync) {
          this._finalizeFrame();
        }
        break;
    }
  }
  getHeight() {
    return this._kernelLines + 20 /* visibleOverscan */;
  }
  setSurfaceFactory(factory) {
    this._surfaceFactory = factory;
  }
  getCurrentLine() {
    return this._state === 3 /* frame */ ? this._lineInState : 0;
  }
  getDebugState() {
    return `${this._getReadableState()}, line = ${this._lineInState}, vblank = ${this.vblank ? "1" : "0"}`;
  }
  _getReadableState() {
    switch (this._state) {
      case 0 /* waitForVsyncStart */:
        return `wait for vsync start`;
      case 1 /* waitForVsyncEnd */:
        return `wait for vsync end`;
      case 2 /* waitForFrameStart */:
        return `wait for frame start`;
      case 3 /* frame */:
        return `frame`;
      case 4 /* overscan */:
        return `overscan`;
    }
  }
  _startFrame() {
    this._setState(3 /* frame */);
    this._surface = this._surfaceFactory();
    this.surfaceBuffer = this._surface.getBuffer();
  }
  _finalizeFrame() {
    if (this._state !== 3 /* frame */) {
      throw new Error(`finalize frame in invalid state ${this._state}`);
    }
    this.newFrame.dispatch(this._surface);
    this._setState(4 /* overscan */);
  }
  _setState(newState) {
    this._state = newState;
    this._lineInState = 0;
  }
  /**
   * Capture in-flight frame state. The handle is opaque, valid only for this
   * instance, and only the most recent capture can be restored. The partial
   * framebuffer is deep copied.
   */
  captureCheckpoint() {
    const buffer = this._surface && this.surfaceBuffer ? this.surfaceBuffer : null;
    const data = {
      owner: this,
      state: this._state,
      lineInState: this._lineInState,
      linesWithoutVsync: this._linesWithoutVsync,
      vsync: this._vsync,
      vblank: this.vblank,
      vblankLines: this._vblankLines,
      kernelLines: this._kernelLines,
      overscanLines: this._overscanLines,
      frameStart: this._frameStart,
      surface: buffer ? buffer.slice() : null
    };
    const handle = Object.freeze(/* @__PURE__ */ Object.create(null));
    frameManagerSnapshots.set(handle, data);
    this._latestCheckpoint = handle;
    return handle;
  }
  /**
   * Restore the latest handle from captureCheckpoint() of this instance. Never
   * dispatches newFrame and never touches listeners, config or the surface
   * factory. The partial framebuffer is copied into the live surface buffer when
   * its size matches, otherwise a surface is obtained from the existing factory.
   * Throws without modifying state if the handle is foreign, stale or
   * incompatible.
   */
  restoreCheckpoint(handle) {
    const data = typeof handle === "object" && handle !== null ? frameManagerSnapshots.get(handle) : void 0;
    if (!data || data.owner !== this) {
      throw new Error("invalid frame manager checkpoint");
    }
    if (handle !== this._latestCheckpoint) {
      throw new Error("stale frame manager checkpoint");
    }
    if (data.vblankLines !== this._vblankLines || data.kernelLines !== this._kernelLines || data.overscanLines !== this._overscanLines || data.frameStart !== this._frameStart) {
      throw new Error("frame manager checkpoint geometry mismatch");
    }
    let surface = null;
    let buffer = null;
    if (data.surface) {
      if (this._surface && this.surfaceBuffer && this.surfaceBuffer.length === data.surface.length) {
        surface = this._surface;
        buffer = this.surfaceBuffer;
      } else {
        if (!this._surfaceFactory) {
          throw new Error("frame manager checkpoint needs a surface factory");
        }
        surface = this._surfaceFactory();
        buffer = surface.getBuffer();
        if (buffer.length !== data.surface.length) {
          throw new Error("frame manager checkpoint surface size mismatch");
        }
      }
      buffer.set(data.surface);
    }
    this._surface = surface;
    this.surfaceBuffer = buffer;
    this._state = data.state;
    this._lineInState = data.lineInState;
    this._linesWithoutVsync = data.linesWithoutVsync;
    this._vsync = data.vsync;
    this.vblank = data.vblank;
  }
};
var frameManagerSnapshots = /* @__PURE__ */ new WeakMap();

// src/vendor/6502ts/upstream/src/machine/stella/tia/DelayQueue.ts
var DelayQueue = class {
  constructor(_length, size) {
    this._length = _length;
    this._nextIndex = 0;
    this._indices = new Uint8Array(255);
    this._latestCheckpoint = null;
    this._queue = new Array(this._length);
    for (let i = 0; i < this._length; i++) {
      this._queue[i] = new QueueEntry(size);
    }
  }
  reset() {
    for (let i = 0; i < this._length; i++) {
      this._queue[i].nextIndex = 0;
    }
  }
  push(address, value, delay) {
    if (delay >= this._length) {
      throw new Error("delay exceeds queue length");
    }
    const currentIndex = this._indices[address];
    if (currentIndex < this._length) {
      this._queue[currentIndex].remove(address);
    }
    const index = (this._nextIndex + delay) % this._length;
    this._queue[index].push(address, value);
    this._indices[address] = index;
    return this;
  }
  execute(handler, scope) {
    const entry = this._queue[this._nextIndex];
    this._nextIndex = (this._nextIndex + 1) % this._length;
    for (let i = 0; i < entry.nextIndex; i++) {
      handler(entry.addresses[i], entry.values[i], scope);
      this._indices[entry.addresses[i]] = 255;
    }
    entry.nextIndex = 0;
  }
  /**
   * Capture the pending delayed writes. The returned handle is opaque, only
   * valid for this instance, and only the most recent capture can be restored.
   * All mutable arrays are deep copied.
   */
  captureCheckpoint() {
    const entries = new Array(this._length);
    for (let i = 0; i < this._length; i++) {
      const entry = this._queue[i];
      entries[i] = {
        size: entry.size,
        nextIndex: entry.nextIndex,
        addresses: entry.addresses.slice(),
        values: entry.values.slice()
      };
    }
    const data = {
      owner: this,
      length: this._length,
      nextIndex: this._nextIndex,
      indices: this._indices.slice(),
      entries
    };
    const handle = Object.freeze(/* @__PURE__ */ Object.create(null));
    delayQueueSnapshots.set(handle, data);
    this._latestCheckpoint = handle;
    return handle;
  }
  /**
   * Restore a handle returned by captureCheckpoint() of this instance. Pending
   * writes are put back exactly as captured; none is executed. Throws, without
   * modifying the queue, if the handle is foreign, stale (not the latest) or
   * incompatible with this queue's shape.
   */
  restoreCheckpoint(handle) {
    const data = typeof handle === "object" && handle !== null ? delayQueueSnapshots.get(handle) : void 0;
    if (!data || data.owner !== this) {
      throw new Error("invalid delay queue checkpoint");
    }
    if (handle !== this._latestCheckpoint) {
      throw new Error("stale delay queue checkpoint");
    }
    if (data.length !== this._length || data.entries.length !== this._length || data.indices.length !== this._indices.length) {
      throw new Error("delay queue checkpoint shape mismatch");
    }
    for (let i = 0; i < this._length; i++) {
      const snapshot = data.entries[i];
      const entry = this._queue[i];
      if (snapshot.size !== entry.size || snapshot.addresses.length !== entry.addresses.length || snapshot.values.length !== entry.values.length) {
        throw new Error("delay queue checkpoint shape mismatch");
      }
    }
    for (let i = 0; i < this._length; i++) {
      const snapshot = data.entries[i];
      const entry = this._queue[i];
      entry.addresses.set(snapshot.addresses);
      entry.values.set(snapshot.values);
      entry.nextIndex = snapshot.nextIndex;
    }
    this._indices.set(data.indices);
    this._nextIndex = data.nextIndex;
  }
};
var delayQueueSnapshots = /* @__PURE__ */ new WeakMap();
var QueueEntry = class {
  constructor(size) {
    this.size = size;
    this.nextIndex = 0;
    this.addresses = new Uint8Array(size);
    this.values = new Uint8Array(size);
  }
  push(address, value) {
    if (this.nextIndex >= this.size) {
      throw new Error("delay queue overflow");
    }
    this.addresses[this.nextIndex] = address;
    this.values[this.nextIndex] = value;
    this.nextIndex++;
  }
  remove(address) {
    let i;
    for (i = 0; i < this.nextIndex; i++) {
      if (this.addresses[i] === address) {
        break;
      }
    }
    if (i < this.nextIndex) {
      this.addresses[i] = this.addresses[this.nextIndex - 1];
      this.values[i] = this.values[this.nextIndex - 1];
      this.nextIndex--;
    }
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/tia/palette.ts
var NTSC = new Uint32Array([
  4278190080,
  4283058762,
  4285493103,
  4287532686,
  4289374890,
  4290822336,
  4292269782,
  4293717228,
  4278208584,
  4279200105,
  4280125062,
  4280984226,
  4281711547,
  4282438354,
  4283099368,
  4283759868,
  4278201468,
  4279322768,
  4280378018,
  4281367220,
  4282224835,
  4283081938,
  4283807711,
  4284532972,
  4278197392,
  4279581091,
  4280832949,
  4282019014,
  4283073237,
  4284061667,
  4284984048,
  4285840636,
  4278190228,
  4279900839,
  4281479864,
  4282927304,
  4284243158,
  4285493220,
  4286611696,
  4287664380,
  4284743812,
  4286192023,
  4287574184,
  4288825016,
  4289944006,
  4290997460,
  4291984608,
  4292906220,
  4286840912,
  4288289128,
  4289540221,
  4290791058,
  4291844516,
  4292897973,
  4293819589,
  4294741204,
  4287627284,
  4288879155,
  4290064974,
  4291184744,
  4292172927,
  4293095317,
  4293951657,
  4294742204,
  4287889408,
  4289141272,
  4290261549,
  4291315778,
  4292238420,
  4293160805,
  4293951605,
  4294742148,
  4287110144,
  4288494360,
  4289746733,
  4290933314,
  4291988052,
  4292976741,
  4293899637,
  4294756484,
  4284755968,
  4286599192,
  4288179501,
  4289759298,
  4291141716,
  4292458341,
  4293643381,
  4294762628,
  4281352192,
  4283327e3,
  4285104429,
  4286750274,
  4288264276,
  4289646949,
  4290963317,
  4292148356,
  4278207488,
  4279920154,
  4281500722,
  4282949704,
  4284267100,
  4285518447,
  4286638208,
  4287691920,
  4278205460,
  4279787317,
  4281171538,
  4282555502,
  4283742087,
  4284862622,
  4285917108,
  4286905544,
  4278204464,
  4279654736,
  4281038445,
  4282290824,
  4283411360,
  4284465847,
  4285454540,
  4286377184,
  4278201416,
  4279520617,
  4280707718,
  4281894562,
  4282884027,
  4283872978,
  4284730600,
  4285587708
]);
var PAL = new Uint32Array([
  4278190080,
  4281019179,
  4283585106,
  4285953654,
  4288124823,
  4290164406,
  4292006610,
  4293717228,
  4278190080,
  4281019179,
  4283585106,
  4285953654,
  4288124823,
  4290164406,
  4292006610,
  4293717228,
  4278212736,
  4279923094,
  4281501611,
  4282948798,
  4284264399,
  4285513951,
  4286632430,
  4287684860,
  4278213700,
  4279925086,
  4281504630,
  4282952844,
  4284269216,
  4285519795,
  4286638788,
  4287691988,
  4278203504,
  4279914889,
  4281494432,
  4282942646,
  4284259017,
  4285509596,
  4286628588,
  4287681788,
  4279526400,
  4281696282,
  4283602994,
  4285444168,
  4287087964,
  4288600431,
  4290046848,
  4291361936,
  4279500912,
  4281670281,
  4283576992,
  4285417654,
  4287061193,
  4288573404,
  4290019564,
  4291334396,
  4284242944,
  4285953562,
  4287532594,
  4288980040,
  4290295900,
  4291545967,
  4292664448,
  4293717136,
  4284219504,
  4285799044,
  4287181462,
  4288563368,
  4289748151,
  4290867142,
  4291920083,
  4292907232,
  4285545472,
  4287191577,
  4288705839,
  4290154052,
  4291405143,
  4292655720,
  4293709433,
  4294762632,
  4285530200,
  4287175278,
  4288688771,
  4290136214,
  4291386535,
  4292636599,
  4293689542,
  4294742228,
  4285538304,
  4287184665,
  4288698927,
  4290147396,
  4291398487,
  4292649320,
  4293703033,
  4294756488,
  4286578740,
  4288027210,
  4289409631,
  4290660466,
  4291779715,
  4292833171,
  4293820578,
  4294742192,
  4287102976,
  4288485914,
  4289737266,
  4290922568,
  4291976284,
  4292964207,
  4293886080,
  4294742160,
  4278190080,
  4281019179,
  4283585106,
  4285953654,
  4288124823,
  4290164406,
  4292006610,
  4293717228,
  4278190080,
  4281019179,
  4283585106,
  4285953654,
  4288124823,
  4290164406,
  4292006610,
  4293717228
]);
var SECAM = new Uint32Array([
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295,
  4278190080,
  4294910241,
  4286135536,
  4294922495,
  4278255487,
  4294967167,
  4282384383,
  4294967295
]);

// src/vendor/6502ts/upstream/src/machine/stella/tia/Tia.ts
var Tia = class _Tia {
  constructor(_config, joystick0, joystick1, paddles, keypads) {
    this._config = _config;
    this.newFrame = new Event();
    this.trap = new Event();
    this._cpu = null;
    this._bus = null;
    this._delayQueue = new DelayQueue(10, 20);
    this._hstate = 0 /* blank */;
    // hclock counter
    this._hctr = 0;
    // collision latch update required?
    this._collisionUpdateRequired = false;
    // Count the extra clocks triggered by move
    this._movementClock = 0;
    // Is the movement clock active and shoud pulse?
    this._movementInProgress = false;
    // do we have an extended hblank triggered by hmove?
    this._extendedHblank = false;
    // Delta during x calculation. Can become temporarily nonzero aftern a rsync.
    this._xDelta = 0;
    // Lines since the last cache-invalidating change. If this is > 1 we can safely use the linecache
    this._linesSinceChange = 0;
    // Max total lines. Used to clear garbage lines.
    this._maxLinesTotal = 0;
    this._colorBk = 4278190080;
    this._priority = 0 /* normal */;
    // bitfield with collision latches
    this._collisionMask = 0;
    this._player0 = new Player(31744 /* player0 */, () => this._flushLineCache());
    this._player1 = new Player(17344 /* player1 */, () => this._flushLineCache());
    this._missile0 = new Missile(8760 /* missile0 */, () => this._flushLineCache());
    this._missile1 = new Missile(4390 /* missile1 */, () => this._flushLineCache());
    this._playfield = new Playfield(1099 /* playfield */, () => this._flushLineCache());
    this._ball = new Ball(2197 /* ball */, () => this._flushLineCache());
    this._waveformAudio = new Array(2);
    this._pcmAudio = null;
    this._audio = new Array(2);
    this._checkpoint = null;
    this._frameManager = new FrameManager(this._config);
    this._frameManager.newFrame.addHandler(_Tia._onNewFrame, this);
    this._palette = this._getPalette(this._config);
    this._input0 = new LatchedInput(joystick0.getFire());
    this._input1 = new LatchedInput(joystick1.getFire());
    this._pcmAudio = new PCMAudio(this._config);
    const pcmChannels = this._pcmAudio.getChannels();
    for (let i = 0; i < 2; i++) {
      this._waveformAudio[i] = new WaveformAudio(this._config);
      this._audio[i] = this._config.pcmAudio ? pcmChannels[i] : this._waveformAudio[i];
    }
    const clockFreq = this._getClockFreq(this._config);
    this._paddles = new Array(4);
    for (let i = 0; i < 4; i++) {
      this._paddles[i] = new PaddleReader(clockFreq, paddles[i]);
    }
    this._keypads = keypads;
    this.reset();
  }
  reset() {
    this._hctr = 0;
    this._movementInProgress = false;
    this._extendedHblank = false;
    this._movementClock = 0;
    this._priority = 0 /* normal */;
    this._hstate = 0 /* blank */;
    this._collisionMask = 0;
    this._colorBk = 4278190080;
    this._linesSinceChange = 0;
    this._collisionUpdateRequired = false;
    this._maxLinesTotal = 0;
    this._xDelta = 0;
    this._delayQueue.reset();
    this._frameManager.reset();
    this._missile0.reset();
    this._missile1.reset();
    this._player0.reset();
    this._player1.reset();
    this._playfield.reset();
    this._ball.reset();
    this._audio[0].reset();
    this._audio[1].reset();
    this._input0.reset();
    this._input1.reset();
    for (let i = 0; i < 4; i++) {
      this._paddles[i].reset();
    }
    this._keypads.reset();
    if (this._cpu) {
      this._cpu.resume();
    }
  }
  setCpu(cpu) {
    this._cpu = cpu;
    return this;
  }
  setCpuTimeProvider(provider) {
    for (let i = 0; i < 4; i++) {
      this._paddles[i].setCpuTimeProvider(provider);
    }
    return this;
  }
  getWidth() {
    return 160;
  }
  getHeight() {
    return this._frameManager.getHeight();
  }
  setSurfaceFactory(factory) {
    this._frameManager.setSurfaceFactory(factory);
    return this;
  }
  getWaveformChannel(i) {
    return this._waveformAudio[i];
  }
  getPCMChannel() {
    return this._pcmAudio;
  }
  setAudioEnabled(state) {
    this._audio[0].setActive(state && this._config.enableAudio);
    this._audio[1].setActive(state && this._config.enableAudio);
  }
  read(address) {
    const lastDataBusValue = this._bus.getLastDataBusValue();
    const usePaddlesPort0 = this._config.controllerPort0 === Config.ControllerType.paddles;
    const usePaddlesPort1 = this._config.controllerPort1 === Config.ControllerType.paddles;
    const useKeypadsPort0 = this._config.controllerPort0 === Config.ControllerType.keypad;
    const useKeypadsPort1 = this._config.controllerPort1 === Config.ControllerType.keypad;
    let result;
    switch (address & 15) {
      case _Tia.Registers.inpt0:
        result = (useKeypadsPort0 ? this._keypads.inpt(0, 0) : 0) | (usePaddlesPort0 ? this._paddles[0].inpt() : 0) | lastDataBusValue & 64;
        break;
      case _Tia.Registers.inpt1:
        result = (useKeypadsPort0 ? this._keypads.inpt(0, 1) : 0) | (usePaddlesPort0 ? this._paddles[1].inpt() : 0) | lastDataBusValue & 64;
        break;
      case _Tia.Registers.inpt2:
        result = (useKeypadsPort1 ? this._keypads.inpt(1, 0) : 0) | (usePaddlesPort1 ? this._paddles[2].inpt() : 0) | lastDataBusValue & 64;
        break;
      case _Tia.Registers.inpt3:
        result = (useKeypadsPort1 ? this._keypads.inpt(1, 1) : 0) | (usePaddlesPort1 ? this._paddles[3].inpt() : 0) | lastDataBusValue & 64;
        break;
      case _Tia.Registers.inpt4:
        result = (useKeypadsPort0 ? this._keypads.inpt(0, 2) : this._input0.inpt()) | lastDataBusValue & 64;
        break;
      case _Tia.Registers.inpt5:
        result = (useKeypadsPort1 ? this._keypads.inpt(1, 2) : this._input1.inpt()) | lastDataBusValue & 64;
        break;
      case _Tia.Registers.cxm0p:
        result = (this._collisionMask & 8760 /* missile0 */ & 31744 /* player0 */ ? 64 : 0) | (this._collisionMask & 8760 /* missile0 */ & 17344 /* player1 */ ? 128 : 0);
        break;
      case _Tia.Registers.cxm1p:
        result = (this._collisionMask & 4390 /* missile1 */ & 17344 /* player1 */ ? 64 : 0) | (this._collisionMask & 4390 /* missile1 */ & 31744 /* player0 */ ? 128 : 0);
        break;
      case _Tia.Registers.cxp0fb:
        result = (this._collisionMask & 31744 /* player0 */ & 2197 /* ball */ ? 64 : 0) | (this._collisionMask & 31744 /* player0 */ & 1099 /* playfield */ ? 128 : 0);
        break;
      case _Tia.Registers.cxp1fb:
        result = (this._collisionMask & 17344 /* player1 */ & 2197 /* ball */ ? 64 : 0) | (this._collisionMask & 17344 /* player1 */ & 1099 /* playfield */ ? 128 : 0);
        break;
      case _Tia.Registers.cxm0fb:
        result = (this._collisionMask & 8760 /* missile0 */ & 2197 /* ball */ ? 64 : 0) | (this._collisionMask & 8760 /* missile0 */ & 1099 /* playfield */ ? 128 : 0);
        break;
      case _Tia.Registers.cxm1fb:
        result = (this._collisionMask & 4390 /* missile1 */ & 2197 /* ball */ ? 64 : 0) | (this._collisionMask & 4390 /* missile1 */ & 1099 /* playfield */ ? 128 : 0);
        break;
      case _Tia.Registers.cxppmm:
        result = (this._collisionMask & 8760 /* missile0 */ & 4390 /* missile1 */ ? 64 : 0) | (this._collisionMask & 31744 /* player0 */ & 17344 /* player1 */ ? 128 : 0);
        break;
      case _Tia.Registers.cxblpf:
        result = this._collisionMask & 2197 /* ball */ & 1099 /* playfield */ ? 128 : 0;
        break;
      default:
        result = 0;
        break;
    }
    return result & 192 | lastDataBusValue & 63;
  }
  peek(address) {
    return this.read(address);
  }
  write(address, value) {
    let v = 0;
    switch (address & 63) {
      case _Tia.Registers.wsync:
        this._cpu.halt();
        break;
      case _Tia.Registers.rsync:
        this._flushLineCache();
        this._rsync();
        break;
      case _Tia.Registers.vsync:
        this._frameManager.setVsync((value & 2) > 0);
        break;
      case _Tia.Registers.vblank:
        this._input0.vblank(value);
        this._input1.vblank(value);
        for (let i = 0; i < 4; i++) {
          this._paddles[i].vblank(value);
        }
        this._keypads.vblank(value);
        this._delayQueue.push(_Tia.Registers.vblank, value, 1 /* vblank */);
        break;
      case _Tia.Registers.enam0:
        this._delayQueue.push(_Tia.Registers.enam0, value, 1 /* enam */);
        break;
      case _Tia.Registers.enam1:
        this._delayQueue.push(_Tia.Registers.enam1, value, 1 /* enam */);
        break;
      case _Tia.Registers.hmm0:
        this._delayQueue.push(_Tia.Registers.hmm0, value, 2 /* hmm */);
        break;
      case _Tia.Registers.hmm1:
        this._delayQueue.push(_Tia.Registers.hmm1, value, 2 /* hmm */);
        break;
      case _Tia.Registers.resm0:
        this._flushLineCache();
        this._missile0.resm(this._resxCounter(), this._hstate === 0 /* blank */);
        break;
      case _Tia.Registers.resm1:
        this._flushLineCache();
        this._missile1.resm(this._resxCounter(), this._hstate === 0 /* blank */);
        break;
      case _Tia.Registers.resmp0:
        this._missile0.resmp(value, this._player0);
        break;
      case _Tia.Registers.resmp1:
        this._missile1.resmp(value, this._player1);
        break;
      case _Tia.Registers.hmclr:
        this._delayQueue.push(_Tia.Registers.hmclr, value, 2 /* hmclr */);
        break;
      case _Tia.Registers.nusiz0:
        this._flushLineCache();
        this._missile0.nusiz(value);
        this._player0.nusiz(value, this._hstate === 0 /* blank */);
        break;
      case _Tia.Registers.nusiz1:
        this._flushLineCache();
        this._missile1.nusiz(value);
        this._player1.nusiz(value, this._hstate === 0 /* blank */);
        break;
      case _Tia.Registers.hmove:
        this._delayQueue.push(_Tia.Registers.hmove, value, 6 /* hmove */);
        break;
      case _Tia.Registers.colubk:
        this._flushLineCache();
        this._colorBk = this._palette[(value & 255) >>> 1];
        break;
      case _Tia.Registers.colup0:
        v = this._palette[(value & 255) >>> 1];
        this._missile0.setColor(v);
        this._player0.setColor(v);
        this._playfield.setColorP0(v);
        break;
      case _Tia.Registers.colup1:
        v = this._palette[(value & 255) >>> 1];
        this._missile1.setColor(v);
        this._player1.setColor(v);
        this._playfield.setColorP1(v);
        break;
      case _Tia.Registers.pf0:
        this._delayQueue.push(_Tia.Registers.pf0, value, 2 /* pf */);
        break;
      case _Tia.Registers.pf1:
        this._delayQueue.push(_Tia.Registers.pf1, value, 2 /* pf */);
        break;
      case _Tia.Registers.pf2:
        this._delayQueue.push(_Tia.Registers.pf2, value, 2 /* pf */);
        break;
      case _Tia.Registers.ctrlpf:
        this._setPriority(value);
        this._playfield.ctrlpf(value);
        this._ball.ctrlpf(value);
        break;
      case _Tia.Registers.colupf:
        this._flushLineCache();
        v = this._palette[(value & 255) >>> 1];
        this._playfield.setColor(v);
        this._ball.color = v;
        break;
      case _Tia.Registers.grp0:
        this._delayQueue.push(_Tia.Registers.grp0, value, 1 /* grp */).push(_Tia.Registers._shuffleP1, 0, 1 /* shufflePlayer */);
        break;
      case _Tia.Registers.grp1:
        this._delayQueue.push(_Tia.Registers.grp1, value, 1 /* grp */).push(_Tia.Registers._shuffleP0, 0, 1 /* shufflePlayer */).push(_Tia.Registers._shuffleBL, 0, 1 /* shuffleBall */);
        break;
      case _Tia.Registers.resp0:
        this._flushLineCache();
        this._player0.resp(this._resxCounter());
        break;
      case _Tia.Registers.resp1:
        this._flushLineCache();
        this._player1.resp(this._resxCounter());
        break;
      case _Tia.Registers.refp0:
        this._delayQueue.push(_Tia.Registers.refp0, value, 1 /* refp */);
        break;
      case _Tia.Registers.refp1:
        this._delayQueue.push(_Tia.Registers.refp1, value, 1 /* refp */);
        break;
      case _Tia.Registers.hmp0:
        this._delayQueue.push(_Tia.Registers.hmp0, value, 2 /* hmp */);
        break;
      case _Tia.Registers.hmp1:
        this._delayQueue.push(_Tia.Registers.hmp1, value, 2 /* hmp */);
        break;
      case _Tia.Registers.vdelp0:
        this._player0.vdelp(value);
        break;
      case _Tia.Registers.vdelp1:
        this._player1.vdelp(value);
        break;
      case _Tia.Registers.enabl:
        this._delayQueue.push(_Tia.Registers.enabl, value, 1 /* enabl */);
        break;
      case _Tia.Registers.hmbl:
        this._delayQueue.push(_Tia.Registers.hmbl, value, 2 /* hmbl */);
        break;
      case _Tia.Registers.resbl:
        this._flushLineCache();
        this._ball.resbl(this._resxCounter());
        break;
      case _Tia.Registers.vdelbl:
        this._ball.vdelbl(value);
        break;
      case _Tia.Registers.cxclr:
        this._flushLineCache();
        this._collisionMask = 0;
        break;
      case _Tia.Registers.audc0:
        this._audio[0].audc(value);
        break;
      case _Tia.Registers.audc1:
        this._audio[1].audc(value);
        break;
      case _Tia.Registers.audf0:
        this._audio[0].audf(value);
        break;
      case _Tia.Registers.audf1:
        this._audio[1].audf(value);
        break;
      case _Tia.Registers.audv0:
        this._audio[0].audv(value);
        break;
      case _Tia.Registers.audv1:
        this._audio[1].audv(value);
        break;
    }
  }
  getDebugState() {
    return `hclock: ${this._hctr}   line: ${this._frameManager.getCurrentLine()}
` + this._frameManager.getDebugState();
  }
  setBus(bus) {
    this._bus = bus;
    return this;
  }
  /**
   * Experimental, unpublished. True if this TIA can be captured exactly: the CPU
   * and bus are attached and audio is either PCM (captured) or disabled by config.
   * Waveform audio state is not captured, so waveform mode with audio enabled is refused.
   */
  canCaptureCheckpoint() {
    return this._cpu !== null && this._bus !== null && (this._config.pcmAudio || !this._config.enableAudio);
  }
  /**
   * Experimental, unpublished. Captures all mutable TIA and helper state into a
   * private per-instance slot and returns an opaque handle. Only the latest handle
   * stays valid. Does not call reset(), resume(), or any audio/input subscription.
   */
  captureCheckpoint() {
    if (!this.canCaptureCheckpoint()) {
      throw new Error("TIA checkpoint requires PCM audio or disabled audio, and an attached CPU and bus");
    }
    this._checkpoint = null;
    const handle = Object.freeze(new _Tia.Checkpoint());
    this._checkpoint = {
      handle,
      hstate: this._hstate,
      hctr: this._hctr,
      collisionUpdateRequired: this._collisionUpdateRequired,
      movementClock: this._movementClock,
      movementInProgress: this._movementInProgress,
      extendedHblank: this._extendedHblank,
      xDelta: this._xDelta,
      linesSinceChange: this._linesSinceChange,
      maxLinesTotal: this._maxLinesTotal,
      colorBk: this._colorBk,
      priority: this._priority,
      collisionMask: this._collisionMask,
      frameManager: this._frameManager.captureCheckpoint(),
      delayQueue: this._delayQueue.captureCheckpoint(),
      player0: this._player0.captureCheckpoint(),
      player1: this._player1.captureCheckpoint(),
      missile0: this._missile0.captureCheckpoint(),
      missile1: this._missile1.captureCheckpoint(),
      playfield: this._playfield.captureCheckpoint(),
      ball: this._ball.captureCheckpoint(),
      pcmAudio: this._pcmAudio.captureCheckpoint(),
      input0: this._input0.captureCheckpoint(),
      input1: this._input1.captureCheckpoint(),
      paddles: this._paddles.map((paddle) => paddle.captureCheckpoint()),
      keypads: this._keypads.captureCheckpoint()
    };
    return handle;
  }
  /**
   * Experimental, unpublished. Restores the state captured by the latest handle.
   * Device references, surface identity and event subscriptions are left intact.
   */
  restoreCheckpoint(handle) {
    const slot = this._checkpoint;
    if (!slot || slot.handle !== handle) {
      throw new Error("TIA checkpoint handle is not the latest checkpoint of this TIA");
    }
    this._hstate = slot.hstate;
    this._hctr = slot.hctr;
    this._collisionUpdateRequired = slot.collisionUpdateRequired;
    this._movementClock = slot.movementClock;
    this._movementInProgress = slot.movementInProgress;
    this._extendedHblank = slot.extendedHblank;
    this._xDelta = slot.xDelta;
    this._linesSinceChange = slot.linesSinceChange;
    this._maxLinesTotal = slot.maxLinesTotal;
    this._colorBk = slot.colorBk;
    this._priority = slot.priority;
    this._collisionMask = slot.collisionMask;
    this._frameManager.restoreCheckpoint(slot.frameManager);
    this._delayQueue.restoreCheckpoint(slot.delayQueue);
    this._player0.restoreCheckpoint(slot.player0);
    this._player1.restoreCheckpoint(slot.player1);
    this._missile0.restoreCheckpoint(slot.missile0);
    this._missile1.restoreCheckpoint(slot.missile1);
    this._playfield.restoreCheckpoint(slot.playfield);
    this._ball.restoreCheckpoint(slot.ball);
    this._pcmAudio.restoreCheckpoint(slot.pcmAudio);
    this._input0.restoreCheckpoint(slot.input0);
    this._input1.restoreCheckpoint(slot.input1);
    for (let i = 0; i < 4; i++) {
      this._paddles[i].restoreCheckpoint(slot.paddles[i]);
    }
    this._keypads.restoreCheckpoint(slot.keypads);
    return this;
  }
  cycle() {
    this._delayQueue.execute(_Tia._delayedWrite, this);
    this._collisionUpdateRequired = false;
    if (this._linesSinceChange < 2) {
      this._tickMovement();
      if (this._hstate === 0 /* blank */) {
        this._tickHblank();
      } else {
        this._tickHframe();
      }
      if (this._collisionUpdateRequired && !this._frameManager.vblank) {
        this._updateCollision();
      }
    } else {
      if (this._hctr === 0) {
        this._cpu.resume();
      }
    }
    if (++this._hctr >= 228) {
      this._nextLine();
    }
    if (this._config.pcmAudio) {
      this._pcmAudio.tick();
    }
  }
  static _delayedWrite(address, value, self) {
    switch (address) {
      case _Tia.Registers.vblank:
        self._flushLineCache();
        self._frameManager.setVblank((value & 2) > 0);
        break;
      case _Tia.Registers.hmove:
        self._flushLineCache();
        self._movementClock = 0;
        self._movementInProgress = true;
        if (!self._extendedHblank) {
          self._clearHmoveComb();
          self._extendedHblank = true;
        }
        self._missile0.startMovement();
        self._missile1.startMovement();
        self._player0.startMovement();
        self._player1.startMovement();
        self._ball.startMovement();
        break;
      case _Tia.Registers.pf0:
        self._playfield.pf0(value);
        break;
      case _Tia.Registers.pf1:
        self._playfield.pf1(value);
        break;
      case _Tia.Registers.pf2:
        self._playfield.pf2(value);
        break;
      case _Tia.Registers.grp0:
        self._player0.grp(value);
        break;
      case _Tia.Registers.grp1:
        self._player1.grp(value);
        break;
      case _Tia.Registers._shuffleP0:
        self._player0.shufflePatterns();
        break;
      case _Tia.Registers._shuffleP1:
        self._player1.shufflePatterns();
        break;
      case _Tia.Registers.hmp0:
        self._player0.hmp(value);
        break;
      case _Tia.Registers.hmp1:
        self._player1.hmp(value);
        break;
      case _Tia.Registers.hmm0:
        self._missile0.hmm(value);
        break;
      case _Tia.Registers.hmm1:
        self._missile1.hmm(value);
        break;
      case _Tia.Registers.hmbl:
        self._ball.hmbl(value);
        break;
      case _Tia.Registers.hmclr:
        self._missile0.hmm(0);
        self._missile1.hmm(0);
        self._player0.hmp(0);
        self._player1.hmp(0);
        self._ball.hmbl(0);
        break;
      case _Tia.Registers.refp0:
        self._player0.refp(value);
        break;
      case _Tia.Registers.refp1:
        self._player1.refp(value);
        break;
      case _Tia.Registers._shuffleBL:
        self._ball.shuffleStatus();
        break;
      case _Tia.Registers.enabl:
        self._ball.enabl(value);
        break;
      case _Tia.Registers.enam0:
        self._missile0.enam(value);
        break;
      case _Tia.Registers.enam1:
        self._missile1.enam(value);
        break;
    }
  }
  static _onNewFrame(surface, self) {
    const linesTotal = self._frameManager.getCurrentLine();
    if (linesTotal > self._maxLinesTotal) {
      self._maxLinesTotal = linesTotal;
    }
    if (linesTotal < self._maxLinesTotal) {
      const buffer = surface.getBuffer(), base = 160 * linesTotal, boundary = self._maxLinesTotal * 160;
      for (let i = base; i < boundary; i++) {
        buffer[i] = 4278190080;
      }
    }
    self.newFrame.dispatch(surface);
  }
  _tickMovement() {
    if (!this._movementInProgress) {
      return;
    }
    if ((this._hctr & 3) === 0) {
      const apply = this._hstate === 0 /* blank */;
      let m = false;
      const movementCounter = this._movementClock > 15 ? 0 : this._movementClock;
      m = this._missile0.movementTick(movementCounter, apply) || m;
      m = this._missile1.movementTick(movementCounter, apply) || m;
      m = this._player0.movementTick(movementCounter, apply) || m;
      m = this._player1.movementTick(movementCounter, apply) || m;
      m = this._ball.movementTick(movementCounter, apply) || m;
      this._movementInProgress = m;
      this._collisionUpdateRequired = m;
      this._movementClock++;
    }
  }
  _tickHblank() {
    switch (this._hctr) {
      case 0:
        this._extendedHblank = false;
        this._cpu.resume();
        break;
      case 67:
        if (!this._extendedHblank) {
          this._hstate = 1 /* frame */;
        }
        break;
      case 75:
        if (this._extendedHblank) {
          this._hstate = 1 /* frame */;
        }
        break;
    }
    if (this._extendedHblank && this._hctr > 67) {
      this._playfield.tick(this._hctr - 68 + this._xDelta);
    }
  }
  _tickHframe() {
    const y = this._frameManager.getCurrentLine(), x = this._hctr - 68 + this._xDelta;
    this._collisionUpdateRequired = true;
    this._playfield.tick(x);
    this._tickSprites();
    if (this._frameManager.isRendering()) {
      this._renderPixel(x, y);
    }
  }
  _tickSprites() {
    this._missile0.tick(true);
    this._missile1.tick(true);
    this._player0.tick();
    this._player1.tick();
    this._ball.tick(true);
  }
  _nextLine() {
    if (this._linesSinceChange >= 2) {
      this._cloneLastLine();
    }
    this._hctr = 0;
    this._playfield.tick(0);
    if (!this._movementInProgress) {
      this._linesSinceChange++;
    }
    this._hstate = 0 /* blank */;
    this._xDelta = 0;
    this._frameManager.nextLine();
    if (this._frameManager.isRendering() && this._frameManager.getCurrentLine() === 0) {
      this._flushLineCache();
    }
  }
  _cloneLastLine() {
    const y = this._frameManager.getCurrentLine();
    if (!this._frameManager.isRendering() || y === 0) {
      return;
    }
    const delta = y * 160, prevDelta = (y - 1) * 160;
    for (let x = 0; x < 160; x++) {
      this._frameManager.surfaceBuffer[delta + x] = this._frameManager.surfaceBuffer[prevDelta + x];
    }
  }
  _getPalette(config) {
    switch (config.tvMode) {
      case Config.TvMode.ntsc:
        return NTSC;
      case Config.TvMode.pal:
        return PAL;
      case Config.TvMode.secam:
        return SECAM;
      default:
        throw new Error("invalid TV mode");
    }
  }
  _getClockFreq(config) {
    return config.tvMode === Config.TvMode.ntsc ? 60 * 228 * 262 /* frameLinesNTSC */ : 50 * 228 * 312 /* frameLinesPAL */;
  }
  _renderPixel(x, y) {
    if (this._frameManager.vblank) {
      this._frameManager.surfaceBuffer[y * 160 + x] = 4278190080;
      return;
    }
    let color = this._colorBk;
    switch (this._priority) {
      case 0 /* normal */:
        color = this._playfield.getPixel(color);
        color = this._ball.getPixel(color);
        color = this._missile1.getPixel(color);
        color = this._player1.getPixel(color);
        color = this._missile0.getPixel(color);
        color = this._player0.getPixel(color);
        break;
      case 1 /* pfp */:
        color = this._missile1.getPixel(color);
        color = this._player1.getPixel(color);
        color = this._missile0.getPixel(color);
        color = this._player0.getPixel(color);
        color = this._playfield.getPixel(color);
        color = this._ball.getPixel(color);
        break;
      case 2 /* score */:
        color = this._ball.getPixel(color);
        color = this._missile1.getPixel(color);
        color = this._player1.getPixel(color);
        color = this._playfield.getPixel(color);
        color = this._missile0.getPixel(color);
        color = this._player0.getPixel(color);
        break;
      default:
        throw new Error("invalid priority");
    }
    this._frameManager.surfaceBuffer[y * 160 + x] = color;
  }
  _updateCollision() {
    this._collisionMask |= ~this._player0.collision & ~this._player1.collision & ~this._missile0.collision & ~this._missile1.collision & ~this._ball.collision & ~this._playfield.collision;
  }
  _clearHmoveComb() {
    if (this._frameManager.isRendering() && this._hstate === 0 /* blank */) {
      const offset = this._frameManager.getCurrentLine() * 160;
      for (let i = 0; i < 8; i++) {
        this._frameManager.surfaceBuffer[offset + i] = 4278190080;
      }
    }
  }
  _resxCounter() {
    return this._hstate === 0 /* blank */ ? this._hctr >= 73 /* lateHblankThreshold */ ? 158 /* lateHblank */ : 159 /* hblank */ : 157 /* frame */;
  }
  _rsync() {
    const x = this._hctr > 68 ? this._hctr - 68 : 0;
    this._xDelta = 157 - x;
    if (this._frameManager.isRendering()) {
      const y = this._frameManager.getCurrentLine(), base = y * 160 + x, boundary = base + (y + 1) * 160;
      for (let i = base; i < boundary; i++) {
        this._frameManager.surfaceBuffer[i] = 4278190080;
      }
    }
    this._hctr = 225;
  }
  _setPriority(value) {
    const priority = value & 4 ? 1 /* pfp */ : value & 2 ? 2 /* score */ : 0 /* normal */;
    if (priority !== this._priority) {
      this._flushLineCache();
      this._priority = priority;
    }
  }
  _flushLineCache() {
    const wasCaching = this._linesSinceChange >= 2;
    this._linesSinceChange = 0;
    if (wasCaching) {
      const rewindCycles = this._hctr;
      for (this._hctr = 0; this._hctr < rewindCycles; this._hctr++) {
        if (this._hstate === 0 /* blank */) {
          this._tickHblank();
        } else {
          this._tickHframe();
        }
      }
    }
  }
};
((Tia2) => {
  let Registers;
  ((Registers2) => {
    Registers2[Registers2["vsync"] = 0] = "vsync";
    Registers2[Registers2["vblank"] = 1] = "vblank";
    Registers2[Registers2["wsync"] = 2] = "wsync";
    Registers2[Registers2["rsync"] = 3] = "rsync";
    Registers2[Registers2["nusiz0"] = 4] = "nusiz0";
    Registers2[Registers2["nusiz1"] = 5] = "nusiz1";
    Registers2[Registers2["colup0"] = 6] = "colup0";
    Registers2[Registers2["colup1"] = 7] = "colup1";
    Registers2[Registers2["colupf"] = 8] = "colupf";
    Registers2[Registers2["colubk"] = 9] = "colubk";
    Registers2[Registers2["ctrlpf"] = 10] = "ctrlpf";
    Registers2[Registers2["refp0"] = 11] = "refp0";
    Registers2[Registers2["refp1"] = 12] = "refp1";
    Registers2[Registers2["pf0"] = 13] = "pf0";
    Registers2[Registers2["pf1"] = 14] = "pf1";
    Registers2[Registers2["pf2"] = 15] = "pf2";
    Registers2[Registers2["resp0"] = 16] = "resp0";
    Registers2[Registers2["resp1"] = 17] = "resp1";
    Registers2[Registers2["resm0"] = 18] = "resm0";
    Registers2[Registers2["resm1"] = 19] = "resm1";
    Registers2[Registers2["resbl"] = 20] = "resbl";
    Registers2[Registers2["audc0"] = 21] = "audc0";
    Registers2[Registers2["audc1"] = 22] = "audc1";
    Registers2[Registers2["audf0"] = 23] = "audf0";
    Registers2[Registers2["audf1"] = 24] = "audf1";
    Registers2[Registers2["audv0"] = 25] = "audv0";
    Registers2[Registers2["audv1"] = 26] = "audv1";
    Registers2[Registers2["grp0"] = 27] = "grp0";
    Registers2[Registers2["grp1"] = 28] = "grp1";
    Registers2[Registers2["enam0"] = 29] = "enam0";
    Registers2[Registers2["enam1"] = 30] = "enam1";
    Registers2[Registers2["enabl"] = 31] = "enabl";
    Registers2[Registers2["hmp0"] = 32] = "hmp0";
    Registers2[Registers2["hmp1"] = 33] = "hmp1";
    Registers2[Registers2["hmm0"] = 34] = "hmm0";
    Registers2[Registers2["hmm1"] = 35] = "hmm1";
    Registers2[Registers2["hmbl"] = 36] = "hmbl";
    Registers2[Registers2["vdelp0"] = 37] = "vdelp0";
    Registers2[Registers2["vdelp1"] = 38] = "vdelp1";
    Registers2[Registers2["vdelbl"] = 39] = "vdelbl";
    Registers2[Registers2["resmp0"] = 40] = "resmp0";
    Registers2[Registers2["resmp1"] = 41] = "resmp1";
    Registers2[Registers2["hmove"] = 42] = "hmove";
    Registers2[Registers2["hmclr"] = 43] = "hmclr";
    Registers2[Registers2["cxclr"] = 44] = "cxclr";
    Registers2[Registers2["cxm0p"] = 0] = "cxm0p";
    Registers2[Registers2["cxm1p"] = 1] = "cxm1p";
    Registers2[Registers2["cxp0fb"] = 2] = "cxp0fb";
    Registers2[Registers2["cxp1fb"] = 3] = "cxp1fb";
    Registers2[Registers2["cxm0fb"] = 4] = "cxm0fb";
    Registers2[Registers2["cxm1fb"] = 5] = "cxm1fb";
    Registers2[Registers2["cxblpf"] = 6] = "cxblpf";
    Registers2[Registers2["cxppmm"] = 7] = "cxppmm";
    Registers2[Registers2["inpt0"] = 8] = "inpt0";
    Registers2[Registers2["inpt1"] = 9] = "inpt1";
    Registers2[Registers2["inpt2"] = 10] = "inpt2";
    Registers2[Registers2["inpt3"] = 11] = "inpt3";
    Registers2[Registers2["inpt4"] = 12] = "inpt4";
    Registers2[Registers2["inpt5"] = 13] = "inpt5";
    Registers2[Registers2["_shuffleP0"] = 240] = "_shuffleP0";
    Registers2[Registers2["_shuffleP1"] = 241] = "_shuffleP1";
    Registers2[Registers2["_shuffleBL"] = 242] = "_shuffleBL";
  })(Registers = Tia2.Registers || (Tia2.Registers = {}));
  class Checkpoint {
    constructor() {
      this.checkpointKind = "tia-checkpoint";
    }
  }
  Tia2.Checkpoint = Checkpoint;
  let TrapReason;
  ((TrapReason2) => {
    TrapReason2[TrapReason2["invalidRead"] = 0] = "invalidRead";
    TrapReason2[TrapReason2["invalidWrite"] = 1] = "invalidWrite";
  })(TrapReason = Tia2.TrapReason || (Tia2.TrapReason = {}));
  class TrapPayload {
    constructor(reason, tia, message) {
      this.reason = reason;
      this.tia = tia;
      this.message = message;
    }
  }
  Tia2.TrapPayload = TrapPayload;
})(Tia || (Tia = {}));

// src/vendor/6502ts/upstream/src/machine/io/Switch.ts
var Switch = class {
  constructor(_state = false) {
    this._state = _state;
    this.stateChanged = new Event();
    this.beforeRead = new Event();
  }
  read() {
    this.beforeRead.dispatch(this);
    return this._state;
  }
  peek() {
    return this._state;
  }
  toggle(state) {
    if (this._state === state) {
      return;
    }
    this._state = state;
    this.stateChanged.dispatch(state);
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/ControlPanel.ts
var ControlPanel = class {
  constructor() {
    this._selectSwitch = new Switch();
    this._resetButton = new Switch();
    this._colorSwitch = new Switch();
    this._difficutlyP0 = new Switch();
    this._difficutlyP1 = new Switch();
  }
  getSelectSwitch() {
    return this._selectSwitch;
  }
  getResetButton() {
    return this._resetButton;
  }
  getColorSwitch() {
    return this._colorSwitch;
  }
  getDifficultySwitchP0() {
    return this._difficutlyP0;
  }
  getDifficultySwitchP1() {
    return this._difficutlyP1;
  }
};

// src/vendor/6502ts/upstream/src/machine/io/DigitalJoystick.ts
var DigitalJoystick = class {
  constructor() {
    this._left = new Switch();
    this._right = new Switch();
    this._up = new Switch();
    this._down = new Switch();
    this._fire = new Switch();
  }
  getLeft() {
    return this._left;
  }
  getRight() {
    return this._right;
  }
  getUp() {
    return this._up;
  }
  getDown() {
    return this._down;
  }
  getFire() {
    return this._fire;
  }
};

// src/vendor/6502ts/upstream/src/machine/io/KeypadController.ts
var KeypadController = class {
  constructor() {
    this._rows = new Array(4);
    for (let row = 0; row < 4; row++) {
      this._rows[row] = new Array(3);
      for (let col = 0; col < 3; col++) {
        this._rows[row][col] = new Switch();
      }
    }
  }
  getKey(row, col) {
    return this._rows[row][col];
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/KeypadsReader.ts
var PROBE_DELAY = 4e-4;
var KeypadsReader = class {
  constructor(_keypads) {
    this._keypads = _keypads;
    this._swacnt = 0;
    this._swcha_out = 0;
    this._returnTimestamp = 0;
    this._latestCheckpoint = null;
    this._cpuTimeProvider = null;
    this.reset();
  }
  setCpuTimeProvider(provider) {
    this._cpuTimeProvider = provider;
    this._returnTimestamp = 0;
  }
  reset() {
    this._swacnt = 0;
    this._swcha_out = 0;
    this._returnTimestamp = 0;
  }
  vblank(value) {
  }
  swcha(value) {
    this._swcha_out = ~value & this._swacnt;
    const currentTimestamp = this._cpuTimeProvider();
    this._returnTimestamp = currentTimestamp + PROBE_DELAY;
  }
  swacnt(value) {
    this._swacnt = value;
  }
  inpt(pad, column) {
    const currentTimestamp = this._cpuTimeProvider();
    let s = currentTimestamp >= this._returnTimestamp ? this._swcha_out : 0;
    if (0 === pad) {
      s = s >> 4;
    }
    let state = false;
    for (let row = 0; row < 4; row++) {
      if (1 === (s & 1)) {
        state = state || this._keypads[pad].getKey(row, column).read();
      }
      s = s >>> 1;
    }
    return state ? 0 : 128;
  }
  captureCheckpoint() {
    const handle = new KeypadsReaderCheckpoint(
      this,
      this._swacnt,
      this._swcha_out,
      this._returnTimestamp
    );
    this._latestCheckpoint = handle;
    return handle;
  }
  restoreCheckpoint(handle) {
    if (!(handle instanceof KeypadsReaderCheckpoint) || handle !== this._latestCheckpoint || handle.owner !== this) {
      throw new Error("KeypadsReader: invalid or stale checkpoint");
    }
    this._swacnt = handle.swacnt;
    this._swcha_out = handle.swchaOut;
    this._returnTimestamp = handle.returnTimestamp;
  }
};
var KeypadsReaderCheckpoint = class {
  constructor(owner, swacnt, swchaOut, returnTimestamp) {
    this.owner = owner;
    this.swacnt = swacnt;
    this.swchaOut = swchaOut;
    this.returnTimestamp = returnTimestamp;
  }
};

// src/vendor/6502ts/upstream/src/machine/io/Paddle.ts
var Paddle = class {
  constructor() {
    this.valueChanged = new Event();
    this._fireSwitch = new Switch();
    this._value = 0.5;
  }
  setValue(value) {
    this._value = value;
    this.valueChanged.dispatch(value);
  }
  getValue() {
    return this._value;
  }
  getFire() {
    return this._fireSwitch;
  }
};

// src/vendor/6502ts/seedrandom-entry.mjs
var import_alea = __toESM(require_alea(), 1);

// src/vendor/6502ts/upstream/src/tools/rng/SeedrandomGenerator.ts
var SeedrandomGenerator = class {
  constructor(_rng) {
    this._rng = _rng;
  }
  single() {
    return this._rng.quick();
  }
  double() {
    return this._rng.double();
  }
  int32() {
    return this._rng.int32();
  }
  int(max) {
    return (this._rng.int32() >>> 0) % (max + 1);
  }
  saveState() {
    return this._rng.state();
  }
};

// src/vendor/6502ts/upstream/src/tools/rng/factory.ts
function createRng(seed) {
  if (seed < 0) {
    seed = Math.random();
  }
  return new SeedrandomGenerator(
    import_alea.default(seed, {
      state: true
    })
  );
}

// src/vendor/6502ts/upstream/src/machine/stella/Board.ts
var Board = class _Board {
  constructor(_config, cartridge, cpuFactory) {
    this._config = _config;
    this.trap = new Event();
    this.clock = new Event();
    this.cpuClock = new Event();
    this.systemReset = new Event();
    this._clockMode = BoardInterface.ClockMode.lazy;
    this._cpuCycles = 0;
    this._trap = false;
    this._executing = false;
    this._checkpoint = null;
    this._audioEnabled = true;
    this._suspended = true;
    this._subClock = 0;
    this._clockHz = 0;
    this._sliceSize = 0;
    this._timer = {
      tick: (clocks) => this.tick(clocks),
      start: (scheduler) => this._start(scheduler),
      stop: () => this._stop(),
      isRunning: () => !!this._runTask
    };
    this._rng = createRng(_config.randomSeed < 0 ? Math.random() : _config.randomSeed);
    cartridge.randomize(this._rng);
    const bus = new Bus();
    if (typeof cpuFactory === "undefined") {
      cpuFactory = (_bus, rng) => new Factory_default(_config.cpuType).create(_bus, rng);
    }
    const controlPanel = new ControlPanel(), joystick0 = new DigitalJoystick(), joystick1 = new DigitalJoystick(), paddles = new Array(4), keypadControllers = new Array(2);
    for (let i = 0; i < 4; i++) {
      paddles[i] = new Paddle();
    }
    for (let i = 0; i < 2; i++) {
      keypadControllers[i] = new KeypadController();
    }
    const keypads = new KeypadsReader(keypadControllers);
    const cpu = cpuFactory(bus, this._rng);
    const pia = new Pia(_config, controlPanel, joystick0, joystick1, paddles, keypads, this._rng);
    const tia = new Tia(_config, joystick0, joystick1, paddles, keypads);
    cpu.setInvalidInstructionCallback(() => this._onInvalidInstruction());
    keypads.setCpuTimeProvider(() => this.getCpuTime());
    tia.setCpu(cpu).setBus(bus).setCpuTimeProvider(() => this.getCpuTime());
    cartridge.setCpu(cpu).setBus(bus).setCpuTimeProvider(() => this.getCpuTime()).setRng(this._rng);
    pia.setBus(bus);
    bus.setTia(tia).setPia(pia).setCartridge(cartridge);
    this._bus = bus;
    this._cpu = cpu;
    this._tia = tia;
    this._pia = pia;
    this._cartridge = cartridge;
    this._controlPanel = controlPanel;
    this._joystick0 = joystick0;
    this._joystick1 = joystick1;
    this._paddles = paddles;
    this._keypad0 = keypadControllers[0];
    this._keypad1 = keypadControllers[1];
    this._bus.event.trap.addHandler(
      (payload) => this.triggerTrap(BoardInterface.TrapReason.bus, payload.message)
    );
    this._clockHz = Config.getClockHz(_config);
    this._sliceSize = 228 * (_config.tvMode === Config.TvMode.ntsc ? 262 : 312);
    this.reset();
  }
  getCpu() {
    return this._cpu;
  }
  getBus() {
    return this._bus;
  }
  getVideoOutput() {
    return this._tia;
  }
  getWaveformChannels() {
    return [0, 1].map((i) => this._tia.getWaveformChannel(i));
  }
  getPCMChannel() {
    return this._tia.getPCMChannel();
  }
  getTimer() {
    return this._timer;
  }
  getConfig() {
    return this._config;
  }
  reset() {
    this._cpu.reset();
    this._tia.reset();
    this._pia.reset();
    this._cartridge.reset();
    this._controlPanel.getResetButton().toggle(false);
    this._controlPanel.getSelectSwitch().toggle(false);
    this._controlPanel.getColorSwitch().toggle(false);
    this._controlPanel.getDifficultySwitchP0().toggle(true);
    this._controlPanel.getDifficultySwitchP1().toggle(true);
    this._subClock = 0;
    this._cpuCycles = 0;
    this.systemReset.dispatch();
    return this;
  }
  boot() {
    let cycles = 0, cpuCycles = 0;
    this.reset();
    if (this._cpu.executionState !== CpuInterface.ExecutionState.boot) {
      throw new Error("Already booted!");
    }
    const wasExecuting = this._executing;
    this._executing = true;
    try {
      while (this._cpu.executionState !== CpuInterface.ExecutionState.fetch) {
        this._cycle();
        cycles++;
        if (this._subClock === 0) {
          cpuCycles++;
        }
      }
    } finally {
      this._executing = wasExecuting;
    }
    this.cpuClock.dispatch(cpuCycles);
    this.clock.dispatch(cycles);
    return this;
  }
  suspend() {
    this._suspended = true;
    this._updateAudioState();
  }
  resume() {
    this._suspended = false;
    this._updateAudioState();
  }
  setAudioEnabled(state) {
    this._audioEnabled = state;
    this._updateAudioState();
  }
  triggerTrap(reason, message) {
    this._stop();
    this._trap = true;
    if (this.trap.hasHandlers) {
      this.trap.dispatch(new BoardInterface.TrapPayload(reason, this, message));
    } else {
      throw new Error(message);
    }
    return this;
  }
  getControlPanel() {
    return this._controlPanel;
  }
  getJoystick0() {
    return this._joystick0;
  }
  getJoystick1() {
    return this._joystick1;
  }
  getKeypad0() {
    return this._keypad0;
  }
  getKeypad1() {
    return this._keypad1;
  }
  getBoardStateDebug() {
    const sep = "============";
    return "TIA:\n" + sep + "\n" + this._tia.getDebugState() + `

PIA:
${sep}
${this._pia.getDebugState()}
`;
  }
  setClockMode(clockMode) {
    this._clockMode = clockMode;
    return this;
  }
  getClockMode() {
    return this._clockMode;
  }
  getPaddle(idx) {
    return this._paddles[idx];
  }
  getCpuTime() {
    return this._cpuCycles / Config.getClockHz(this._config) * 3;
  }
  tick(requestedCycles) {
    const wasExecuting = this._executing;
    this._executing = true;
    try {
      return this._tick(requestedCycles);
    } finally {
      this._executing = wasExecuting;
    }
  }
  /**
   * Experimental, unpublished. True if the board is idle (no running timer, active
   * trap, boot or tick in progress), the CPU is a StateMachineCpu at an instruction
   * fetch boundary, and audio is PCM or disabled by config (waveform mode is refused).
   *
   * The board cannot see the cartridge type. The integration must enforce the
   * scoped eligibility (first unbanked 4K cartridge, ROM unchanged since boot)
   * before calling captureCheckpoint(). Cartridge state is not captured.
   */
  canCaptureCheckpoint() {
    const cpu = this._cpu;
    return this._isCheckpointIdle() && (this._config.pcmAudio || !this._config.enableAudio) && cpu instanceof StateMachineCpu_default && cpu.canCaptureFetchCheckpoint() && this._tia.canCaptureCheckpoint();
  }
  /**
   * Experimental, unpublished. Captures subclock, CPU cycle count, clock mode, CPU,
   * bus, PIA and TIA into a private slot; only the latest handle stays valid.
   * Physical input is not captured: restore keeps whatever the caller currently
   * holds on the controllers (expected neutral). RNG state, the cartridge, the audio
   * enabled/suspended flags and event subscriptions are not captured or touched.
   */
  captureCheckpoint() {
    const cpu = this._cpu;
    if (!this.canCaptureCheckpoint() || !(cpu instanceof StateMachineCpu_default)) {
      throw new Error("board is not in a state that can be checkpointed");
    }
    this._checkpoint = null;
    const handle = Object.freeze(new _Board.Checkpoint());
    this._checkpoint = {
      handle,
      subClock: this._subClock,
      cpuCycles: this._cpuCycles,
      clockMode: this._clockMode,
      cpu: cpu.captureFetchCheckpoint(),
      bus: this._bus.captureCheckpoint(),
      pia: this._pia.captureCheckpoint(),
      tia: this._tia.captureCheckpoint()
    };
    return handle;
  }
  /**
   * Experimental, unpublished. Restores the state of the latest handle. Does not
   * call reset(), dispatch clock/cpuClock/systemReset/trap events, or touch the
   * audio enable state.
   */
  restoreCheckpoint(handle) {
    const slot = this._checkpoint;
    const cpu = this._cpu;
    if (!slot || slot.handle !== handle) {
      throw new Error("board checkpoint handle is not the latest checkpoint of this board");
    }
    if (!this._isCheckpointIdle() || !(cpu instanceof StateMachineCpu_default)) {
      throw new Error("board is not in a state that can be restored from a checkpoint");
    }
    cpu.restoreFetchCheckpoint(slot.cpu);
    this._bus.restoreCheckpoint(slot.bus);
    this._pia.restoreCheckpoint(slot.pia);
    this._tia.restoreCheckpoint(slot.tia);
    this._subClock = slot.subClock;
    this._cpuCycles = slot.cpuCycles;
    this._clockMode = slot.clockMode;
    return this;
  }
  _isCheckpointIdle() {
    return !this._runTask && !this._trap && !this._executing;
  }
  _tick(requestedCycles) {
    let i = 0, cycles = 0, cpuCycles = 0, lastExecutionState = this._cpu.executionState;
    this._trap = false;
    while (i++ < requestedCycles && !this._trap) {
      this._cycle();
      cycles++;
      if (this._subClock === 0) {
        cpuCycles++;
        this._cpuCycles++;
      }
      if (lastExecutionState !== this._cpu.executionState) {
        lastExecutionState = this._cpu.executionState;
        if (this._cpu.executionState === CpuInterface.ExecutionState.fetch) {
          this._cartridge.notifyCpuCycleComplete();
          if (this._clockMode === BoardInterface.ClockMode.instruction && cpuCycles > 0 && this.cpuClock.hasHandlers) {
            this.cpuClock.dispatch(cpuCycles);
            cpuCycles = 0;
          }
        }
      }
    }
    if (cpuCycles > 0 && this.cpuClock.hasHandlers) {
      this.cpuClock.dispatch(cpuCycles);
    }
    if (cycles > 0 && this.clock.hasHandlers) {
      this.clock.dispatch(cycles);
    }
    return cycles;
  }
  getSubclock() {
    return this._subClock;
  }
  static _executeSlice(board, _timeSlice) {
    const slice = _timeSlice ? Math.round(_timeSlice * board._clockHz / 1e3) : board._sliceSize;
    return board.tick(slice) / board._clockHz * 1e3;
  }
  _updateAudioState() {
    this._tia.setAudioEnabled(this._audioEnabled && !this._suspended);
  }
  _cycle() {
    this._tia.cycle();
    if (this._subClock++ >= 2) {
      this._pia.cycle();
      this._cpu.cycle();
      this._subClock = 0;
    }
  }
  _start(scheduler) {
    if (this._runTask) {
      return;
    }
    this._runTask = scheduler.start(
      _Board._executeSlice,
      this,
      1e3 / (this._config.tvMode === Config.TvMode.ntsc ? 60 : 50)
    );
  }
  _stop() {
    if (!this._runTask) {
      return;
    }
    this._runTask.stop();
    this._runTask = void 0;
  }
  _onInvalidInstruction() {
    this.triggerTrap(BoardInterface.TrapReason.cpu, "invalid instruction");
  }
};
((Board2) => {
  class Checkpoint {
    constructor() {
      this.checkpointKind = "board-checkpoint";
    }
  }
  Board2.Checkpoint = Checkpoint;
})(Board || (Board = {}));

// src/vendor/6502ts/upstream/src/machine/stella/cartridge/CartridgeInterface.ts
var CartridgeInterface;
((CartridgeInterface2) => {
  let TrapReason;
  ((TrapReason2) => {
    TrapReason2[TrapReason2["invalidRead"] = 0] = "invalidRead";
    TrapReason2[TrapReason2["invalidWrite"] = 1] = "invalidWrite";
    TrapReason2[TrapReason2["other"] = 2] = "other";
  })(TrapReason = CartridgeInterface2.TrapReason || (CartridgeInterface2.TrapReason = {}));
  class TrapPayload {
    constructor(reason, cartridge, message) {
      this.reason = reason;
      this.cartridge = cartridge;
      this.message = message;
    }
  }
  CartridgeInterface2.TrapPayload = TrapPayload;
})(CartridgeInterface || (CartridgeInterface = {}));

// src/vendor/6502ts/upstream/src/machine/stella/cartridge/AbstractCartridge.ts
var AbstractCartridge = class {
  constructor() {
    this.trap = new Event();
  }
  async init() {
  }
  reset() {
  }
  read(address) {
    return 0;
  }
  peek(address) {
    return this.read(address);
  }
  write(address, value) {
  }
  getType() {
    return "unknown" /* unknown */;
  }
  setCpu(cpu) {
    return this;
  }
  setBus(bus) {
    return this;
  }
  setRng(rng) {
    return this;
  }
  setCpuTimeProvider(provider) {
    return this;
  }
  notifyCpuCycleComplete() {
  }
  randomize(rng) {
  }
  triggerTrap(reason, message) {
    if (this.trap.hasHandlers) {
      this.trap.dispatch(new CartridgeInterface.TrapPayload(reason, this, message));
    } else {
      throw new Error(message);
    }
  }
};

// src/vendor/6502ts/upstream/src/machine/stella/cartridge/Cartridge4k.ts
var Cartridge4k = class extends AbstractCartridge {
  constructor(buffer) {
    super();
    // A12 - A15 masked out -> 0x1000 bytes of ROM
    this._rom = new Uint8Array(4096);
    if (buffer.length !== 4096) {
      console.warn(`buffer has invalid size for 4K image: ${buffer.length} bytes`);
    }
    const len = Math.min(4096, buffer.length);
    for (let i = 0; i < 4096 && i < buffer.length; i++) {
      this._rom[4095 - i] = buffer[len - 1 - i];
    }
  }
  read(address) {
    return this._rom[address & 4095];
  }
  getType() {
    return "vanilla_4k" /* vanilla_4k */;
  }
};

// src/vendor/6502ts/upstream/src/video/surface/RGBASurfaceInterface.ts
var RGBASurfaceInterface;
((RGBASurfaceInterface2) => {
  let ByteOrder;
  ((ByteOrder2) => {
    ByteOrder2[ByteOrder2["rgba"] = 0] = "rgba";
  })(ByteOrder = RGBASurfaceInterface2.ByteOrder || (RGBASurfaceInterface2.ByteOrder = {}));
})(RGBASurfaceInterface || (RGBASurfaceInterface = {}));

// src/vendor/6502ts/upstream/src/video/surface/ArrayBufferSurface.ts
var ArrayBufferSurface = class _ArrayBufferSurface {
  constructor() {
    this._height = 0;
    this._width = 0;
    this._buffer = null;
  }
  static createFromArrayBuffer(width, height, buffer) {
    return new _ArrayBufferSurface().replaceUnderlyingBuffer(width, height, buffer);
  }
  replaceUnderlyingBuffer(width, height, buffer) {
    if (width * height * 4 !== buffer.byteLength) {
      throw new Error("surface size mismatch");
    }
    this._width = width;
    this._height = height;
    this._underlyingBuffer = buffer;
    this._buffer = new Uint32Array(this._underlyingBuffer);
    return this;
  }
  getUnderlyingBuffer() {
    return this._underlyingBuffer;
  }
  resetUnderlyingBuffer() {
    this._width = this._height = 0;
    this._underlyingBuffer = this._buffer = null;
    return this;
  }
  getWidth() {
    return this._width;
  }
  getHeight() {
    return this._height;
  }
  getBuffer() {
    return this._buffer;
  }
  getByteOrder() {
    return RGBASurfaceInterface.ByteOrder.rgba;
  }
  fill(value) {
    for (let i = 0; i < this._buffer.length; i++) {
      this._buffer[i] = value;
    }
    return this;
  }
};
export {
  ArrayBufferSurface,
  Board,
  Cartridge4k,
  Config
};
