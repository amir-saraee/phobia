"use strict";

// ---------- Phobia clinical info ----------
// Plain-language psychoeducation for each phobia. Rooted in CBT / exposure
// therapy — the same framing a clinician would use, kept short and warm.
//
// Each entry has:
//   summary     — 2–3 sentence explanation of the phobia
//   prevalence  — short stat about how common it is
//   physical    — body sensations the user might recognise
//   cognitive   — typical thought patterns ("what if…")
//   behaviour   — the avoidance loop the phobia drives
//   science     — why graduated exposure helps (habituation, inhibitory learning)
//   tips        — phobia-specific coping micro-skills
//   warning     — when to step back and consider a professional

const PhobiaInfo = {
  heights: {
    summary: "Acrophobia is an intense fear of high places. The pull-toward-the-edge sensation and a body that braces for falling are part of an over-cautious reflex — not a sign of weakness or imminent danger.",
    prevalence: "Roughly 1 in 20 adults have height-related phobia symptoms strong enough to disrupt daily life.",
    physical: ["Vertigo / spinning", "Quickened heart rate", "Sweaty palms", "Wobbly legs", "Tightness in stomach"],
    cognitive: ["\"I'll lose control and jump.\"", "\"The railing will give way.\"", "\"I can't breathe up here.\""],
    behaviour: ["Avoiding balconies, lifts with glass walls, hikes with drop-offs", "Refusing certain jobs or trips"],
    science: "Heights phobia recruits an overactive vestibular-fear response. Staying with the height — without escape — lets your nervous system learn the railing holds, the ground stays put, and the panic curve naturally falls (habituation).",
    tips: [
      "Plant your feet. Notice five points of contact between your body and something solid.",
      "Look at the horizon, not the drop. The brain calms with a stable visual anchor.",
      "Grip the railing with conscious pressure — proprioception tells your body \"I am held.\"",
      "Slow your exhale to twice the length of your inhale. This vagal-tone trick lowers heart rate."
    ],
    warning: "Severe panic attacks, blackout sensations, or avoiding everyday stairs/lifts are signs to work with a clinical psychologist, not an app."
  },

  water: {
    summary: "Aquaphobia is a fear of water, most often of water you can't stand up in or see through. It can start with one bad moment as a child, or with never having been taught to swim.",
    prevalence: "Around 2–3 in 100 people have it strongly enough to change what they do.",
    physical: ["A gasp, and breath that won't settle", "Tight chest and jaw", "Heavy or tingling legs", "Dread before you even reach the shore"],
    cognitive: ["\"Something is below me.\"", "\"I'll be pulled under.\"", "\"I'll freeze and go down.\""],
    behaviour: ["Staying off boats, beaches and bridges", "Never going deeper than the knees", "Not saying why"],
    science: "Some of this fear is good sense, and that part stays. The rest fades the way other fears do: by being near water, safely and in steps, long enough for the thing you dread not to happen.",
    tips: [
      "Let the cold gasp pass before you decide anything. It usually takes a minute or two.",
      "Tense legs sink and loose legs float. Try it in the shallow end, holding on.",
      "Look at the water you're afraid of. Not looking keeps the picture in your head.",
      "Learn to swim with a teacher who knows you're frightened. Skill and exposure work well together."
    ],
    warning: "Never practise alone, and never go deeper than you can stand unless someone qualified is with you. If you find it hard to wash or bathe, please talk to a doctor or therapist."
  },

  dogs: {
    summary: "Cynophobia is an intense, lasting fear of dogs. It can start with a frightening moment with a dog, with watching someone else be scared of one, or simply with being told dogs are dangerous — and many people can't remember how it began at all. However it started, the brain's alarm has learned to treat every dog as that dog.",
    prevalence: "Specific phobias affect roughly 7–9% of adults in any given year, and animal phobias — dogs among them — are one of the most common kinds. Exposure-based treatment helps most people who try it; for specific phobias it can sometimes be done in a single long session with a therapist.",
    physical: ["Heart pounding, breath quick and shallow", "Shoulders up, jaw tight", "Sweaty palms, shaky legs", "Freezing — or a strong urge to run"],
    cognitive: ["\"It's going to bite me.\"", "\"It's going to run at me / jump on me.\"", "\"If it barks, I'll panic.\"", "\"The owner can't control it.\""],
    behaviour: [
      "Crossing the street, or turning back, when a dog appears",
      "Checking every path and park for dogs before going out",
      "Never turning your back on a dog; keeping it in sight at all times",
      "Holding someone's arm, or standing behind them, near a dog",
      "Declining visits to friends who have pets"
    ],
    science: "Avoidance is what keeps the fear alive: every escape brings relief, and the relief teaches the brain \"that was close — the dog was dangerous\". Staying near a dog instead — long enough for the alarm to rise and fall on its own, and for your prediction (\"it'll bite\") to be tested — teaches the opposite. Keep watching the dog rather than looking away, just with soft eyes: dogs read a long, hard stare as rude.",
    tips: [
      "Read the body, not the noise: a loose, wiggly body, soft eyes and a wide wag mean relaxed. A stiff body, a hard stare or a growl mean \"give me some space\".",
      "Move slowly and stay loose. A still, relaxed person is boring to a dog — which is exactly what you want.",
      "Let a dog come to you and sniff. Sniffing is how dogs say hello; you don't have to do anything.",
      "If you choose to pet, stroke the side or chest (not over the head), stop after a few seconds, and see whether it leans in for more.",
      "Most barking is alerting or excitement, not attack — watch the tail and body. Giving space to a real warning is good dog manners; stepping away from every dog is avoidance."
    ],
    warning: "If a real dog attack is in your past, or the fear is stopping you from leaving the house, work with a therapist (ideally trauma-informed) alongside any practice here."
  },

  spiders: {
    summary: "Arachnophobia is one of the most common specific phobias. The brain is biased to over-detect spider-shaped patterns — useful 200,000 years ago, less useful in your living room today.",
    prevalence: "Roughly 3–5% of adults have arachnophobia at clinical intensity; many more have a strong dislike.",
    physical: ["Goosebumps", "A crawling sensation on skin", "Recoil reflex", "Quick scan-the-room behaviour"],
    cognitive: ["\"It will run at me.\"", "\"There must be more I can't see.\"", "\"It's poisonous.\""],
    behaviour: ["Refusing to enter cellars/garages", "Asking someone else to clear webs", "Constant ceiling-scanning at home"],
    science: "Looking at a still spider is the practice. Avoidance keeps the brain certain it's dangerous. Sustained looking — five seconds, then ten, then thirty — without the feared event happening teaches the system: \"the spider sat there. Nothing happened.\"",
    tips: [
      "Watch the legs in motion — most spiders move in pulses, not lunges.",
      "Stand a fixed distance. You're not getting closer; you're just observing.",
      "Trace its outline with your eyes. Active looking blocks rumination.",
      "Tell yourself \"this is a small animal that wants to get away from me.\""
    ],
    warning: "If your fear extends to a panic that you might be infested, or you can't enter rooms in your own home, please see a CBT therapist."
  },

  enclosed: {
    summary: "Claustrophobia is fear of being trapped or unable to escape. It blooms in tight spaces, lifts, MRI scanners, and crowded transport.",
    prevalence: "About 5–7% of adults; women slightly more often than men.",
    physical: ["Air-hunger feeling", "Heat in the chest", "Heart pounding", "Tunnel vision"],
    cognitive: ["\"I won't be able to breathe.\"", "\"The doors won't open.\"", "\"I'll lose my mind in here.\""],
    behaviour: ["Taking stairs over lifts", "Sitting at the end of rows", "Refusing scans/tunnels"],
    science: "The body interprets enclosure as a threat. Staying inside — long enough to notice you can still breathe and the walls don't move — rewrites the prediction. The first 30–60 seconds are the hardest; the curve falls after that.",
    tips: [
      "Touch the walls deliberately. Solid + still + my-touch = safe.",
      "Count slow breaths to twenty. Doesn't matter if some are short — the count is the anchor.",
      "Look at one fixed point. Eyes that dart fuel the panic loop.",
      "Remind yourself: \"the air in here is the same as the air outside.\""
    ],
    warning: "If this fear keeps you from medical care or daily travel, ask your doctor to refer you. Exposure with a trained therapist helps many people."
  },

  flying: {
    summary: "Aviophobia is a fear of flying. It's often several fears in one: the height, the closed door, the odd noises, and having no control over any of it.",
    prevalence: "Many people feel uneasy about flying; a few in every hundred avoid it altogether.",
    physical: ["Poor sleep for days before", "Hands locked on the armrest", "A stomach that drops at every bump", "Listening hard to the engines"],
    cognitive: ["\"What was that noise?\"", "\"We're falling.\"", "\"If I panic up here, I can't get out.\""],
    behaviour: ["Driving for two days instead", "A drink to get on board", "Watching the crew's faces"],
    science: "Flying is among the safest ways to travel, and knowing that rarely helps on its own. What helps is learning what the sounds and movements are, and then staying with them until your body believes it.",
    tips: [
      "Rough air is like a rough road: uncomfortable, and something planes are built for.",
      "Watch the water in a cup. It shows how little the plane really moved.",
      "Open your hands. Holding on tells your brain there's something to hold on for.",
      "Tell the crew you're nervous. They hear it on most flights."
    ],
    warning: "If you've had panic attacks on a plane, a fear-of-flying course or a therapist who works with exposure is a good place to start."
  },

  needles: {
    summary: "Trypanophobia is a fear of injections and blood tests. It's the one common phobia where people really do faint: the heart speeds up, then blood pressure drops.",
    prevalence: "Up to 1 in 4 adults say needles frighten them, and it's a common reason for putting off vaccines and tests.",
    physical: ["Cold, wet palms", "Feeling sick", "Grey or narrow vision", "Sometimes, fainting"],
    cognitive: ["\"It'll hurt more than I can bear.\"", "\"I'll faint in front of everyone.\"", "\"They won't stop if I ask.\""],
    behaviour: ["Cancelling at the last minute", "Saying it's been done when it hasn't", "Avoiding dentists and check-ups"],
    science: "The jab takes a couple of seconds; the dread can take weeks. Looking at it in steps shrinks the dread. For fainting there's a separate skill, applied tension: tightening your muscles keeps your blood pressure up.",
    tips: [
      "Tense your arms, legs and middle for 10–15 seconds, until your face feels warm. Ease off for 20–30. Repeat about five times.",
      "Say it first: \"I'm nervous about needles.\" Ask them to tell you each step and to wait until you're ready.",
      "If you've ever fainted, ask to lie down.",
      "Book the next one while you're still pleased about this one."
    ],
    warning: "If this fear has made you miss care you need, tell your doctor. It's common, and it usually responds quickly to treatment."
  },

  snakes: {
    summary: "Ophidiophobia is the fear of snakes. Like spiders, it's partly evolved — humans are wired to spot serpentine shapes faster than most other patterns.",
    prevalence: "About 3% of adults at clinical intensity, though one-third of adults have some unease.",
    physical: ["Sharp gasp", "Frozen body or sudden flight reflex", "Skin crawl"],
    cognitive: ["\"It can strike from anywhere.\"", "\"It's poisonous.\"", "\"There must be more.\""],
    behaviour: ["Avoiding grass, hikes, garden work; refusing reptile zones at zoos"],
    science: "Snakes left to themselves don't pursue people. Watching one behind glass, from the doorway and then nearer over weeks, builds the new prediction: \"it doesn't come for me.\" The freeze response loosens in proportion to time spent looking.",
    tips: [
      "Most snakes are non-venomous and want to escape, not attack. Knowing this helps the body believe it.",
      "Trace the snake's outline with your eyes — active observation calms the threat-detector.",
      "Anchor your feet. Weight in the heels means \"I'm here, I'm not running.\"",
      "Talk yourself through it: \"It's coiled. It's still. It's busy being a snake.\""
    ],
    warning: "If you live in a region with venomous species, learn the local first-aid; healthy caution is different from phobia. With any wild snake: stop, back away slowly, and never touch it."
  },

  speaking: {
    summary: "Glossophobia — fear of public speaking — is the most commonly reported social fear. The body treats a row of eyes as a primal threat (judgement = ancestral exclusion).",
    prevalence: "About 75% of adults report some speaking fear; 10–15% have it strongly enough to avoid presentations entirely.",
    physical: ["Dry mouth", "Shaky voice", "Heart in throat", "Hot face / sweat", "Blank-mind moments"],
    cognitive: ["\"They're going to judge me.\"", "\"I'll forget everything.\"", "\"I'll be exposed as a fraud.\""],
    behaviour: ["Saying no to talks, weddings, work meetings; calling in sick; over-preparing then under-delivering"],
    science: "Audiences are usually rooting for you, not against you. Every successful speaking exposure — even a shaky one — provides evidence that the worst-case prediction is wrong. The voice settles in proportion to how often it's used in front of others.",
    tips: [
      "Make eye contact with three friendly faces in different parts of the room.",
      "Pause. Your pause feels longer to you than to them. Use silence for breath.",
      "Speak 10% slower than feels natural. The brain interprets slow voice as confident voice — and yours catches up.",
      "Have a one-line opener you've memorised cold. Once you've started, autopilot kicks in."
    ],
    warning: "If speaking anxiety has cost you jobs or relationships, a CBT therapist plus this kind of practice resolves it for most people."
  },

  driving: {
    summary: "Vehophobia (sometimes called amaxophobia) is fear of driving. It often follows an accident, near-miss, or panic attack at the wheel — the brain pairs the vehicle with the panic and the body refuses to be there again.",
    prevalence: "Estimates put it at 5–15% of adults; many people avoid only specific contexts like motorways, bridges, or driving in rain.",
    physical: ["Tight grip on the steering wheel", "Tunnel vision", "Heart pounding at junctions", "Sudden derealisation"],
    cognitive: ["\"I'll lose control of the car.\"", "\"What if a panic attack hits at speed?\"", "\"That driver behind is too close.\""],
    behaviour: ["Avoiding motorways, refusing to drive at night, taking 30-minute detours to dodge bridges"],
    science: "Each calm minute behind the wheel is data. The brain wants every drive to be evidence that the steering wheel does not equal panic. Practising on quiet streets first, then graduating, lets the new \"safe\" memory build before being tested at speed.",
    tips: [
      "Drop your shoulders. The grip can be light. Your hands know what to do.",
      "Look further ahead than you think — three cars ahead, not at the bumper in front.",
      "Slow your exhale to twice your inhale, especially at junctions.",
      "Plan a stopping point if you need it. Knowing you can pull over reduces the urge to."
    ],
    warning: "If driving fear follows a serious accident, a trauma-aware therapist (EMDR or trauma-focused CBT) is more appropriate than self-led practice."
  },

  storms: {
    summary: "Astraphobia is fear of thunder and lightning. The flash, the wait, the boom — and the inability to control any of it — pull on a primitive part of the brain that hasn't updated to modern houses with lightning rods.",
    prevalence: "Roughly 2–3% of adults at clinical intensity; far more children carry milder versions into adulthood.",
    physical: ["Startle response on every flash", "Heart racing during the wait between flash and thunder", "Hiding indoors / wanting a bathtub / closet"],
    cognitive: ["\"What if it strikes the house?\"", "\"What if the power goes out?\"", "\"I can't control any of this.\""],
    behaviour: ["Tracking weather apps obsessively, refusing to leave home if storms are forecast, taking sedatives during storms"],
    science: "Houses are very effective Faraday cages. Lightning seeks the easiest path to ground — usually a tree or a rod, not a person inside a building. Counting the seconds between flash and thunder gives you a real distance measure (every 3 seconds ≈ 1 km away) — a piece of evidence-based control to replace catastrophising.",
    tips: [
      "Count between flash and rumble. Each count is a kilometre of safety.",
      "Stand back from windows. Then notice that you can; the storm is not in your room.",
      "Have a comfort task ready: tea, a familiar book. Action is often more grounding than stillness.",
      "Remind yourself: each strike lasts under a second. The fear lasts longer than the event."
    ],
    warning: "If storms cause panic attacks or stop you sleeping, CBT for specific phobia is the best-evidenced treatment."
  },

  dark: {
    summary: "Nyctophobia is fear of the dark. It's natural in childhood and often persists or returns in adulthood — the brain fills missing visual data with worst-case guesses.",
    prevalence: "About 11% of adults report meaningful dark-fear; most have learned ways to manage it (nightlights, white-noise machines).",
    physical: ["Heightened startle response", "Hyper-aware listening", "Tense neck and shoulders"],
    cognitive: ["\"Something is in here that I can't see.\"", "\"What was that sound?\"", "\"I won't be able to react in time.\""],
    behaviour: ["Sleeping with lights on, avoiding cellars/garages at night, checking under the bed/closet"],
    science: "The dark itself is neutral. The fear comes from the brain rapidly generating threats to fill the visual gap. Sustained exposure — staying in a dim room and noticing the threats don't materialise — quiets that generator. Within 60–90 seconds, your eyes adjust enough to see real shapes, which weakens the imagined ones.",
    tips: [
      "Stand still and let your eyes adjust. Forty seconds is usually enough to see most outlines.",
      "Name what you see. Naming activates the language centre and quiets the threat centre.",
      "Move slowly and deliberately. Confident movement signals to your body that the room is safe.",
      "Acknowledge the imagined fear, then check: is anything actually different from how this room looks in daylight?"
    ],
    warning: "If your dark-fear is rooted in a specific traumatic event (break-in, assault), please work with a trauma therapist alongside any practice."
  },
};

window.PhobiaInfo = PhobiaInfo;
