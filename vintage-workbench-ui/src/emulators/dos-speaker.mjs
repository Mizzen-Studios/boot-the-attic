// SPDX-License-Identifier: MIT
// Opt-in PIT channel 2 square-wave output. Not Sound Blaster/OPL/DAC audio.
export function createDosSpeaker({createContext=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()}={}){
 let context=null,oscillator=null,gain=null,enabled=false,paused=false,disposed=false,generation=0,volume=1,signal={enabled:false,frequency:0};
 function apply(){if(!context||!oscillator||!gain)return;const hz=Number.isFinite(signal.frequency)?Math.min(20000,Math.max(0,signal.frequency)):0;oscillator.frequency.setValueAtTime(hz,context.currentTime);gain.gain.setValueAtTime(enabled&&!paused&&signal.enabled&&hz>0?0.08*volume:0,context.currentTime);}
 function reset(){signal={enabled:false,frequency:0};apply();}
 return{
  async enable(value){const own=++generation;if(disposed)throw Error('The DOS speaker is closed.');if(!value){enabled=false;apply();return false;}
   try{if(!context){context=createContext();oscillator=context.createOscillator();gain=context.createGain();gain.gain.setValueAtTime(0,context.currentTime);oscillator.type='square';oscillator.connect(gain);gain.connect(context.destination);oscillator.start();}await context.resume();if(own!==generation||disposed)return false;if(context.state!=='running')throw Error('Browser audio is suspended. Enable the speaker again from a click.');enabled=true;apply();return true;}
   catch(error){if(own===generation&&!disposed){enabled=false;apply();}throw Error('PC speaker audio is unavailable: '+(error.message||error));}
  },
  signal(value){signal={enabled:value?.enabled===true,frequency:value?.frequency};apply();},
  pause(value){paused=!!value;apply();},reset,
  setVolume(value){if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>1)throw new RangeError('Invalid DOS speaker volume.');if(disposed)return;volume=value;apply();},
  dispose(){if(disposed)return;disposed=true;generation++;enabled=false;reset();try{oscillator?.stop();oscillator?.disconnect();gain?.disconnect();}finally{context?.close()?.catch?.(()=>{});context=oscillator=gain=null;}},
  get enabled(){return enabled;}
 };
}
