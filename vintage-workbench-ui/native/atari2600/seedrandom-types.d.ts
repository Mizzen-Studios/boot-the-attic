// Only the Alea API used by this hardware subset. Runtime uses the actual
// unmodified seedrandom/lib/alea.js implementation, never this declaration.
export interface AleaState {c:number; s0:number; s1:number; s2:number;}
export interface AleaPRNG {
  ():number;
  quick():number;
  int32():number;
  double():number;
  state():AleaState;
}
export function alea(seed:string | number, options?:{state?:boolean | AleaState}):AleaPRNG;
