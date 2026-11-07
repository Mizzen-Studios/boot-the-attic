// Original SECOND LIFE simple cartridge mapping, not copied upstream board code.
// Inherit only the already-pinned cartridge interface/event plumbing. No vendor
// source or generated hardware bundle is modified. RAM boards are not implied.
import {Cartridge4k} from '../vendor/6502ts/hardware.mjs';
import {atari2600CartridgeInfo} from './atari2600-format.mjs';
const HOTSPOTS = Object.freeze({f8:0xff8, f6:0xff6, f4:0xff4});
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
