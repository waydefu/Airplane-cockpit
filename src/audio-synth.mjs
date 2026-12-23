// SPDX-License-Identifier: GPL-2.0-only
// Sounds made in the browser from noise and tones: wind and the distant apron, and those that audio-items.mjs can put back.
// No recording is used. Each is rendered once, off the main thread, into a loop. For new sounds see audio-beds.mjs.
/** `tone`: contains a steady tone, which needs another kind of seam. */
export const SYNTHESISED=Object.freeze({
  wind:{seconds:12.1,channels:1},gust:{seconds:8.7,channels:2},apron:{seconds:10.3,channels:1},
  // As they were before they were improved; unused unless PUT_BACK in audio-items.mjs names them.
  oldRain:{seconds:6.1,channels:2},oldPump:{seconds:4,channels:1,tone:true},oldGpu:{seconds:5,channels:1,tone:true}
});

const RATE=24000,LEAD=.25,FADE=.6; // Hz, seconds

/**
 * Folds the tail after the loop into its start, so the loop wraps without a seam: with equal power for noise, evenly for
 * a tone, whose tail is the same wave as its start.
 */
export function foldLoop(data,start,length,fade,tone=false){
  for(let i=0;i<fade;i++){
    const t=(i+.5)/fade,up=tone?t:Math.sin(t*Math.PI/2),down=tone?1-t:Math.cos(t*Math.PI/2);
    data[start+i]=data[start+i]*up+data[start+length+i]*down;
  }
  return data;
}
export function fillNoise(data,seed=1){
  let x=seed>>>0||1;
  for(let i=0;i<data.length;i++){x=Math.imul(x,1664525)+1013904223|0;data[i]=x/2147483648;}
  return data;
}

/** Builds one bed on an OfflineAudioContext. noiseCache keeps the noise that all of them share. */
export async function renderSynth(name,Offline,noiseCache){
  const spec=SYNTHESISED[name],length=Math.round(spec.seconds*RATE);
  const lead=Math.round(LEAD*RATE),fade=Math.round(FADE*RATE);
  const ctx=new Offline(spec.channels,lead+length+fade,RATE);
  if(!noiseCache.buffer){
    noiseCache.buffer=ctx.createBuffer(1,Math.round(13.3*RATE),RATE); // buffers may be shared between contexts
    fillNoise(noiseCache.buffer.getChannelData(0),20261);
  }
  const noise=noiseCache.buffer;
  const merger=spec.channels>1?ctx.createChannelMerger(spec.channels):null;
  if(merger)merger.connect(ctx.destination);
  const outputs=[];
  for(let ch=0;ch<spec.channels;ch++){
    const g=ctx.createGain();
    if(merger)g.connect(merger,0,ch);else g.connect(ctx.destination);
    outputs.push(g);
  }
  const source=(buffer,offset)=>{const s=ctx.createBufferSource();s.buffer=buffer;s.loop=true;s.start(0,offset);return s;};
  const chain=(from,to,gain,...filters)=>{
    let node=from;
    for(const [type,frequency,Q=.7] of filters){
      const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=Q;node.connect(f);node=f;
    }
    const g=ctx.createGain();g.gain.value=gain;node.connect(g);g.connect(to);return {gain:g,last:node};
  };
  // The nearest frequency with a whole number of waves per loop.
  const tone=(to,type,frequency,gain,...filters)=>{
    const o=ctx.createOscillator();o.type=type;o.frequency.value=Math.round(frequency*spec.seconds)/spec.seconds;o.start();
    return chain(o,to,gain,...filters);
  };
  // Swell with a whole number of cycles per loop, so the level also matches at the seam.
  const swell=(param,cycles,depth)=>{
    const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=cycles/spec.seconds;g.gain.value=depth;
    o.connect(g);g.connect(param);o.start();
  };
  outputs.forEach((out,ch)=>{
    const white=source(noise,1.7+ch*5.3);
    if(name==="wind"){
      const a=chain(white,out,.9,["lowpass",190],["highpass",45]);swell(a.gain.gain,2,.3);swell(a.gain.gain,5,.15);
    }else if(name==="gust"){
      const a=chain(white,out,.35,["bandpass",430,1.1],["lowpass",900]);swell(a.gain.gain,1,.2);swell(a.gain.gain,3,.1);
      swell(a.last.frequency,2,170);
    }else if(name==="apron"){
      const a=chain(white,out,.9,["lowpass",130],["highpass",50]);swell(a.gain.gain,1,.25);
      const b=chain(white,out,.05,["bandpass",620,3]);swell(b.gain.gain,2,.03);
    }else if(name==="oldRain"){
      chain(white,out,.1,["highpass",900],["lowpass",4200]);
      // Single drops on the skin and windshield: sparse impulses through two resonances.
      const drops=ctx.createBuffer(1,lead+length+fade,RATE),d=drops.getChannelData(0);
      let x=77+ch*991;
      const random=()=>{x=Math.imul(x,1664525)+1013904223|0;return (x>>>8)/16777216;};
      for(let i=0;i<d.length;i+=1+Math.floor(-Math.log(1-random())*RATE/140))d[i]=(random()<.5?-1:1)*(.25+random()**4*2.4);
      const hits=ctx.createBufferSource();hits.buffer=drops;hits.start();
      chain(hits,out,1.6,["bandpass",2300,2.2]);chain(hits,out,1.7,["bandpass",620,3]);
    }else if(name==="oldPump"){
      // Whine of the gears over the hum of the motor.
      tone(out,"sawtooth",196,.35,["lowpass",900]);tone(out,"triangle",588,.4);tone(out,"sine",1177,.16);
      chain(white,out,.12,["bandpass",1500,1.5]);
    }else if(name==="oldGpu"){
      // A diesel at constant speed: firing frequency, its half, and the fan of the radiator.
      const a=tone(out,"sawtooth",75,.55,["lowpass",420]);swell(a.gain.gain,3,.05);
      tone(out,"triangle",37.4,.5);chain(white,out,.3,["bandpass",700,.8]);chain(white,out,.8,["lowpass",140],["highpass",40]);
    }
  });
  const buffer=await ctx.startRendering();
  for(let ch=0;ch<spec.channels;ch++)foldLoop(buffer.getChannelData(ch),lead,length,fade,spec.tone);
  return {buffer,loopStart:lead/RATE,loopEnd:(lead+length)/RATE};
}

