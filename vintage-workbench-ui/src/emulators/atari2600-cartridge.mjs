// Original SECOND LIFE simple cartridge mapping, not copied upstream board code.
// Inherit only the already-pinned cartridge interface/event plumbing. No vendor
// source or generated hardware bundle is modified. RAM boards are not implied.
import {Cartridge4k} from '../vendor/6502ts/hardware.mjs';
import {atari2600CartridgeInfo} from './atari2600-format.mjs';
const HOTSPOTS = Object.freeze({f8:0xff8, f6:0xff6, f4:0xff4});
// Opaque bank tokens. Contents live here, never on the frozen token object.
const BANK_STATES = new WeakMap();
export class Atari2600Cartridge extends Cartridge4k {
  #bytes; #board; #bank; #banks; #hotspot;
  constructor(program, options) {
    const info = atari2600CartridgeInfo(program, options);
    super(new Uint8Array(4096));
    this.#bytes = program.slice(); this.#board = info.board; this.#banks = info.banks;
    this.#hotspot = HOTSPOTS[info.board];
    this.reset();
  }
  // Deterministic power-on selection: final bank contains the startup vectors.
  // The console Reset button remains a RIOT input, not a cartridge power cycle.
  reset() { this.#bank = this.#banks - 1; }
  /** Currently selected zero-based bank. Read-only; never changes the bank. */
  get activeBank() { return this.#bank; }
  /** Opaque token for the selected bank. Reads and writes nothing on the bus. */
  saveBankState() {
    const token = Object.freeze(Object.create(null));
    BANK_STATES.set(token, {owner: this, bytes: this.#bytes, bank: this.#bank});
    return token;
  }
  /** True only for a token from this live cartridge with the same immutable ROM array. */
  canRestoreBankState(token) {
    const state = typeof token === 'object' && token !== null ? BANK_STATES.get(token) : undefined;
    return state !== undefined && state.owner === this && state.bytes === this.#bytes &&
      Number.isInteger(state.bank) && state.bank >= 0 && state.bank < this.#banks;
  }
  /** Restores the bank only. Validates fully before changing anything. */
  restoreBankState(token) {
    if (!this.canRestoreBankState(token)) throw new Error('Cartridge bank state does not belong to this cartridge.');
    this.#bank = BANK_STATES.get(token).bank;
  }
  #select(address) {
    const offset = address & 0xfff;
    if (this.#hotspot !== undefined && offset >= this.#hotspot && offset < this.#hotspot + this.#banks) this.#bank = offset - this.#hotspot;
  }
  read(address) { this.#select(address); return this.peek(address); }
  // CPU writes also decode hotspots, independent of the value on the data bus.
  write(address, _value) { this.#select(address); }
  // Debugger peeks MUST NOT change the bank, even when inspecting a hotspot.
  peek(address) { return this.#bytes[this.#board === '2k' ? address & 0x7ff : this.#bank * 4096 + (address & 0xfff)]; }
  getType() { return this.#board === '2k' || this.#board === '4k' ? `vanilla_${this.#board}` : `bankswitch_${this.#bytes.length / 1024}k_${this.#board.toUpperCase()}`; }
}
