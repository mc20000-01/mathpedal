export const instPresets = {
  fm: { wave: 'sin(TAU*p+a*8*exp(-t*3)*sin(TAU*p*(1+floor(b*4))))', freq: 'f', amp: 'min(1,t*200)*exp(-t*0.5)*exp(-r*8)' },
  sine: { wave: 'sin(TAU*p)', freq: 'f', amp: 'min(1,t*200)*exp(-r*8)' },
  organ: { wave: '(sin(TAU*p)+0.5*sin(TAU*2*p)+0.25*sin(TAU*3*p))*0.6', freq: 'f*(1+0.004*sin(TAU*5*t))', amp: 'min(1,t*100)*exp(-r*10)' },
  pluck: { wave: 'tri(p)*0.7+sin(TAU*p)*0.3', freq: 'f', amp: 'exp(-t*(2+a*8))*exp(-r*20)' },
  fold: { wave: 'sin((1+a*8)*sin(TAU*p))', freq: 'f', amp: 'min(1,t*200)*exp(-r*8)' },
  saw: { wave: 'saw(p)*0.6', freq: 'f*(1+0.003*sin(TAU*(2+b*8)*t))', amp: 'min(1,t*100)*exp(-r*6)' },
  grit: { wave: 'sin(TAU*p)+b*0.3*rnd()', freq: 'f*pow(2,sin(t*a*20)*0.02)', amp: 'min(1,t*200)*exp(-r*10)' }
};

export const fxPresets = {
  fuzz: 'tanh(x*(1+a*30))*0.6',
  crush: 'crush(x,2+floor(a*30))',
  ringMod: 'mix(x,x*sin(TAU*(20+a*1000)*t),b)',
  echo: 'x+b*0.9*dy(floor(0.05*sr+a*0.6*sr))',
  tremolo: 'x*(1-b+b*(0.5+0.5*sin(TAU*(1+a*14)*t)))',
  fold: 'sin(x*(1+a*6))',
  lowpass: 'mix(y1,x,0.001+a*a)',
  chorus: 'x*0.5+dx(floor(sr*(0.015+0.01*a*sin(TAU*(0.2+b*3)*t))))*0.5',
  clean: 'x'
};

export const defaultFxOrder = ['fuzz', 'crush', 'ringMod', 'echo', 'tremolo', 'fold', 'lowpass', 'chorus'];
