declare name "Onpa Acid";
// Mono synth, SH-101 manner: one oscillator into two cascaded lowpasses (24 dB), a VCA, then drive, partly ring-modulated.
import("stdfaust.lib");
op = library("onpa.lib");

freq = hslider("freq [unit:Hz]", 220, 20, 4000, .01);
gain = hslider("gain", .7, 0, 1, .001);
gate = button("gate");
wave = nentry("[0]wave [style:menu{'Sine':0;'Triangle':1;'Square':2;'Sawtooth':3}]", 2, 0, 3, 1) : int;
cutoff = hslider("[1]cutoff [unit:Hz][scale:log]", 420, 60, 8000, 1);
resonance = hslider("[2]resonance [unit:dB]", 9, 0, 24, .1);
depth = hslider("[3]filter depth [unit:cent]", 1400, 0, 6000, 10);
decay = hslider("[4]filter decay [unit:s]", .14, .01, 1, .001);
release = hslider("[5]release [unit:s]", .08, .003, 1, .001);
drive = hslider("[6]drive", 1.5, 1, 4, .1);
metal = hslider("[7]metal", .3, 0, 1, .01);
ring = hslider("[8]metal pitch [unit:Hz]", 293, 50, 2000, 1);

sinceHit = ((+(1) : *(1 - (gate > gate'))) ~ _) / ma.SR;
opening = gate * (sinceHit < .01);
bend = opening * depth * 1.4 * gain : si.smooth(ba.tau2pole(select2(opening > 0, decay, .003)));
vca = gate * .16 : si.smooth(ba.tau2pole(select2(gate > 0, release, .002)));
filterHz = cutoff * pow(2, bend / 1200);

// Web Audio normalises the overshoot of its square and sawtooth to 1.
source = os.osc(freq), os.triangle(freq), os.square(freq) * .848, os.sawtooth(freq) * .848 : ba.selectn(4, wave);
// Below 2 the drive is a soft, clean path; from 2 up it is a hard one, louder with the setting.
clean = drive < 2 : si.smooth(ba.tau2pole(.5));
dirty = select2(drive < 2, drive / 4, 0) : si.smooth(ba.tau2pole(.5));
carrier = os.osc(ring + 9 * os.osc(.013));
process = source : op.lowpass(filterHz, 0) : op.lowpass(filterHz, resonance) : *(vca)
  <: op.shaper(1.5) * clean, op.shaper(4) * dirty, _ * carrier * metal :> op.highpass(160, .7);
