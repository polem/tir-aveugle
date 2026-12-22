declare name "Onpa Kick";
// Deep house kick in the Kerri Chandler manner: round and boomy, a soft warm knock, a long saturated sub tail,
// and a small noise click kept so HRTF can still localise it.
import("stdfaust.lib");
op = library("onpa.lib");

gate = button("gate");
start = hslider("[0]pitch start [unit:Hz][scale:log]", 125, 40, 500, 1);
end = hslider("[1]pitch end [unit:Hz][scale:log]", 55, 30, 120, .1);
drop = hslider("[2]pitch drop [unit:s]", .11, .005, .4, .001);
decay = hslider("[3]body decay [unit:s]", .6, .05, .8, .01);
sub = hslider("[4]sub level", .55, 0, 1, .01);
subDecay = hslider("[5]sub decay [unit:s]", .7, .05, .8, .01);
knock = hslider("[6]knock level", .35, 0, 1, .01);
click = hslider("[7]click level", .16, 0, 1, .01);
drive = hslider("[8]drive", 2.2, .5, 8, .1);
tone = hslider("[9]tone [unit:Hz][scale:log]", 2400, 200, 12000, 10);

hit = gate > gate';
t = ((+(1) : *(1 - hit)) ~ _) / ma.SR;
struck = max(hit) ~ _;
envelope(peak, attack, decay) = struck * (t < attack + decay) * ba.if(t < attack, peak * t / attack, peak * pow(1e-4 / max(peak, 1e-4), (t - attack) / decay));
sweep(from, to, glide) = from * pow(to / from, min(t / glide, 1));
tuned(f) = sin(2 * ma.PI * phase) with { phase = (+(f / ma.SR) : ma.frac : *(1 - hit)) ~ _; };

body = tuned(sweep(start, end, drop)) * envelope(1, .003, decay)
  + tuned(end) * envelope(sub, .008, subDecay)
  + tuned(sweep(210, 120, .02)) * envelope(knock, .002, .045);
noise = no.noise : op.highpass(3200, .7) : *(envelope(click, .001, .006));
process = (body : op.shaper(drive) : op.lowpass(tone, 1)) + noise;
