# The Tenth Lantern: review pack for a clinician

*Prepared 24 December 2026, updated 26 December 2026 to match the game.*

Thank you for looking at this. The Tenth Lantern is a free browser game for practising everyday fears. No clinician took part in making it. Please tell us **what to keep, change or remove**, starting with anything that could hurt someone.

- **Short of time?** Answer the ten questions marked ★. We can go through them on a 30-minute call.
- **A tick and three words** is enough for any question.
- **You don't have to play first**, but one or two trials will help.

> [!IMPORTANT]
> This pack describes the game as it stood on 26 December 2026. If you see different wording on the public website, the game has changed since. Please tell us which you are commenting on.

## 1. The game on one page

**What it is.** You choose one of nine fears: dogs, spiders, snakes, heights, the dark, small spaces, needles, flying or deep water. Each has five short 3D trials, from easy to hard. You go closer, stay for a while, and say how scared you are. It runs on a computer or phone, in English and Persian. A headset is optional.

**Who it is for.** Teenagers and adults who want to practise a fear. Anyone with the link can play, alone, and nobody checks who they are or how they are.

**What it says it is.** Every player sees this first:

> A practice game about how fear works — not therapy, and no substitute for a professional. `src/app/boot.js:46`

The About page adds:

> Not therapy, not diagnosis, not a medical device. It was made for curiosity and education. If a fear is seriously limiting your life, a trained clinician can run real exposure work with you safely — bring the report; it makes a good first conversation. `src/app/views-journey.js:937`

**What it borrows from.** Graded exposure, plus two ideas from inhibitory learning: say what you expect and then check, and practise in more than one place [2]. Exposure is well supported for specific phobia. In a review of 33 randomised trials it did better than the alternatives [1]. In one trial with 100 adults, an automated headset programme for fear of heights did much better than usual care. It took about two hours in total, had a psychologist in the room, and did not test people at real heights [3].

**None of that is evidence about this game.**

- No one with a phobia has tested it.
- It has only been tried on simulated phones and headsets, not real ones.
- We don't know if it helps, does nothing, or makes some people worse.

**What it keeps.** Ratings stay in the player's own browser. Answers to the safety question are never sent anywhere. Players can choose to send a feedback note.

<!-- pagebreak -->

## 2. How a trial works

**1. The card.** The player reads what is coming and steps in. The very first card asks nothing. From the second trial on, they can also pick a place and say what they fear will happen. One line under the button opens the safety question.

![The card before a trial: title, place, what the player fears will happen, the Step in button, and the safety check line](img/trial-card.jpg)

**2. In the trial.** The player walks closer and stays, for between 12 seconds and about a minute. "Step out" and "Calm" (slow breathing) are always at the top. The game asks "How scared are you right now?" on a narrow scale at the edge of the screen, from 0 calm to 10 panic: once soon after the hard part begins, and once when the time is up. It asks again only while the numbers stay high. Nothing stops while it asks, and it goes away by itself if nobody answers. The staying part ends sooner if the numbers come down, but it never needs them to.

![In the trial: the question "How scared are you right now?" on a scale at the right, with Step out and Calm at the top left](img/check-in.jpg)

**3. The results.** The page shows how long they stayed, their highest number and their last one, and says whether what they feared happened. They can change the highest number, and are asked nothing more about it. The page then suggests another round, the next trial, or stopping for today.

![The results page: how long the player stayed, their highest and last number, and three rounds side by side](img/results.jpg)

**4. Real steps.** Finishing a trial unlocks a small, optional step in real life, such as looking at photos of dogs.

![Real steps for dogs](img/real-steps.jpg)

<!-- pagebreak -->

## 3. Questions, most important first

Indented lines are the game's exact words, with ‹ › around anything the game fills in. The small code after each one tells our team where to find it.

### ★ 1. The real steps: are they safe for anyone, anywhere?

**Where:** the list of real steps for each fear. Nobody goes with the player or knows where they are.

> Look at a spider behind glass, from the doorway `src/app/progress.js:84`

> Watch a real spider from a metre away `src/app/progress.js:85`

> Sit in a dark room that isn't your bedroom `src/app/progress.js:106`

> Ride a lift to the top floor and back, alone `src/app/progress.js:113`

> The back seat of a bus, or a seat on a bumpy train. Hold a cup of water and watch it, not your stomach. `src/app/progress.js:129`

> Put your face in a basin of water `src/app/progress.js:136`

**Why we chose them:** each is the next small step after a trial. While writing this pack we took out five ideas we thought unsafe, and put milder ones in their place:

- sitting in a closed parked car, which heats up fast even on mild days [5]
- standing "between carriages" on a train, which New York's subway forbids [6]
- staying in a room with a house spider, and catching a small one. Some small spiders are dangerous, such as widows [7], and some Australian spiders can kill [8]
- walking through a dark home without lights
- standing on a stair with no hand on the rail

The public website has had the new steps since 24 December 2026.

**We ask:** are the new ones safe, and do they still practise the fear? Is any other step a worry, such as the basin of water for someone who faints or has seizures?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### ★ 2. What the game teaches about dogs

**Where:** in the dog trials, the player names what the dog is doing, then reads what it means.

> An excited hello. Dogs in this game always stop; a real one might not. If a strange dog runs up, stand still, side-on, and look away. Never run. `src/app/realm-data.js:473`

> A dog that drinks with you nearby is usually at ease. With a real one, wait until it has finished its water or food. `src/app/realm-data.js:449`

> Excited, not angry: the loose, bouncy body gives it away. The wag alone doesn't. A stiff dog can wag too. `src/app/realm-data.js:471`

**Why we chose it:** it gives the player something to watch besides their own fear, and people may use it on real dogs. Until 24 December 2026 the game said that a dog running up with a wagging tail "always stops", so we changed it. A vet group says a wagging tail does not always mean a dog wants contact [9]. If a loose dog comes up, the American Kennel Club says to stand still, "whether he seems friendly or not" [10]. The US public health agency says to stay still, avoid eye contact, stand side-on and never run [46].

**We ask:** is this right, and is it enough? Only players who meet this moment in a trial read it. Should everyone?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### ★ 3. Habits the game suggests dropping

**Where:** the closing page after all five trials. For dogs it is called "Keep the yard open". The player is told to "try each thing once without it".

> Looking out of the window for dogs before you leave, holding someone's arm, never taking your eyes off a dog on a lead `src/app/views-journey.js:305`

> Looking away every time, numbing cream you don't need: try each thing once without it. Keep the tensing. That one is a skill. If you've ever fainted, keep lying down for it, and keep bringing someone. `src/app/views-journey.js:323`

> Standing by the door, checking the exits, keeping a door ajar `src/app/views-journey.js:317`

> The night-light, the phone torch, checking the wardrobe — try each thing once without it. (Keep a light on for stairs, or for walking around.) `src/app/views-journey.js:314`

**Why we chose it:** dropping safety signals is one suggested way to strengthen exposure [2]. But some habits are plain good sense. On 24 December 2026 we took out two: "checking the street first", which could be read as traffic, and bringing someone along to a needle, which people who faint may need.

**We ask:** which of these are safety behaviours, and which are just safety?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### ★ 4. When to stop, and when to call for help

**Where:** the safety check. It opens from the first notice, Settings, About, or inside a trial.

> Stop if you feel faint, unwell, or more scared than you can bear. Stepping out is never a failure. `src/app/safety.js:177`

> Call your emergency number for a seizure, chest pain, or trouble breathing that doesn't ease. See a doctor or therapist if the fear stays worse for days, or gets in the way of your life. `src/app/safety.js:178`

**Why we chose it:** we wanted one careful line for everybody. But some panic attacks come with chest pain, and a usual seizure in someone with known epilepsy does not always need an ambulance [11].

**We ask:** is this right, too broad, or missing something?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### ★ 5. The safety question, and who should not play alone

**Where:** behind one line on the card, “Fainting, seizures, panic or trauma? Safety check”. The line shows from the second trial on, until it is answered or has been there three times. It is also always in the lantern panel, Settings and About.

> Has any of this happened to you? `src/app/safety.js:97`

> Four things that can make practice safer for you. Optional. `src/app/safety.js:99`

![The safety check, opened from a trial card](img/safety-question.jpg)

**Why we chose it:** the question used to stand open on the card. People were met by a health form before they could play, so on 24 December 2026 we folded it to one line. Fewer people may answer it that way. We asked only about things the game can change something for. It does **not** ask about heart disease, pregnancy, psychosis or dissociation, thoughts of suicide, medicines, or age. No answer stops anyone from playing. The privacy page says:

> It is made for teenagers and adults; younger children should play with an adult. `privacy.html:102`

**We ask:** is one line enough, or must everyone be asked? What must be added? Should any answer mean "please don't play this alone"? Is it right to offer this to teenagers without a parent knowing, and from what age?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### ★ 6. A trauma behind the fear

**Where:** shown to players who chose that answer.

> Start with the first trials and stop whenever you like. The results page won't push the next trial while your fear is still high. A fear like this is best faced with a professional beside you: a doctor can point you to a trauma therapist. `src/app/safety.js:102`

> That's very high. **You don't have to push through.** Calm and Step out are at the top. `src/app/safety.js:60`

**Why we chose it:** we did not want to shut people out for being honest. The NHS describes treatment for PTSD as planned with a GP and a specialist [12]. "Still high" means a worst rating of 5 or more, which is our own line.

**We ask:** is it acceptable for this person to go on alone at all? If so, is 5 the right line?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### ★ 7. Fainting and tensing

**Where:** the first line follows the answer "Fainting". The second is for everyone, when fear rises in a needle trial.

> Needle trials remind you to sit or lie down, and the “Hold to tense” button comes one trial earlier. Tensing your arms, legs and middle for 10 to 15 seconds can help stop a faint. Ask a doctor first if you're pregnant or have a health problem, or if nobody has checked why you faint. `src/app/safety.js:101`

> If you go light-headed, **tense** your arms, legs and middle. It lifts your blood pressure. `src/app/realm-data.js:1032`

**Why we chose it:** two NHS leaflets teach the same 10 to 15 seconds [13, 14]. The evidence that tensing prevents fainting is thin: one trial with 20 adults [4]. "Ask a doctor first if you're pregnant" is ours. One of the leaflets is written for pregnant women and does not say it. It does say to be careful where you have a health problem.

**We ask:** are the cautions right? Should we add "keep the arm being injected loose"?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### ★ 8. Seizures, light and headsets

**Where:** after the answer "Seizures", and before a headset is used.

> Flashing and flickering lights are now held steady. Some light still moves, like a flame or a passing lamp. Play in a lit room, sit back and take breaks. Don't use a VR headset unless your doctor says it's OK. If a light feels wrong, cover one eye with your hand, look away and stop. `src/app/safety.js:104`

> A headset fills your whole view, so flashing light can hit harder. Please don't use one unless your doctor says it's OK. `src/app/safety.js:70`

**Why we chose it:** covering one eye is the Epilepsy Society's advice [15]. We worked out from the code that no room light flashes more than three times in a second, the limit in web accessibility rules [16]. **Nobody has measured it.** The headset warning can be passed with one tap.

**We ask:** is a warning enough, or should the headset stay off for this answer? Should we promise "held steady" before it has been measured?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### ★ 9. When fear goes very high

**Where:** the first line shows in a trial, after a rating of 8 or more, to players who said "Panic attacks". The next two are for everyone, on the results page after a very high rating.

> This may be the top of the wave. **It passes.** Calm and Step out are at the top. `src/app/safety.js:59`

> That one ran high. How are you right now? `src/app/views-trial.js:1463`

> Nothing needs to happen next. Slow your breathing for a minute, stay at this trial for a few more passes, or take a step down. Any of those is progress. If the fear is still very strong now that you're out, please reach someone who can help. `src/app/views-trial.js:1464`

**Why we chose it:** we want to be kind without telling people they did it wrong. The NHS says most panic attacks last 5 to 20 minutes, and to stay where you are if you can [17].

**We ask:** is it right to offer "a few more passes" straight after a very high fear?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### ★ 10. What we say about leaving, and about fear coming down

**Where:** the first line shows when someone backs away in a trial. The next three are in a one-minute explainer. The last is on the results page.

> Backing off quiets the alarm fast, but it learns nothing. Step back in when you're ready. `src/app/realm-data.js:997`

> Relief every time — and every next dog hits **harder**. Escape works for a minute and costs you the next encounter. `src/app/views-journey.js:28`

> Up, then down on its own — and every next dog hits **softer**. Same alarm, learning. That's exposure. `src/app/views-journey.js:29`

> Stay until it falls `src/app/views-journey.js:246`

> You ended on ‹8›, and you stayed anyway. It doesn't have to come down for this to work. `src/app/views-trial.js:1244`

**Why we chose it:** the explainer came first and teaches that fear must fall. The last line came later and says it needn't, in keeping with inhibitory learning [2]. They disagree. "It learns nothing" may also shame someone who needed to step out.

**We ask:** which account should the game teach? How would you say "leaving is allowed" and "staying helps" in one breath?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### 11. "What do you fear will happen?"

**Where:** the first choices on every card, and again before a real step.

> I won't be able to stay `src/app/realm-data.js:517`

> I'll panic, and it won't stop `src/app/realm-data.js:518`

> I won't be able to stand the feeling `src/app/realm-data.js:519`

**Why we chose them:** nothing in the game can bite or fall, so it can't test an accident. It can test whether you cope. Afterwards it answers honestly. After the second one, if a 9 or 10 has not come down, it says:

> That happened. `src/app/views-trial.js:1152`

Before a real step, the choices include dangers that could come true, such as these for a pool and a clinic:

> I'll go under and not come up `src/app/realm-data.js:838`

> I'll faint `src/app/realm-data.js:760`

**We ask:** are these the right three? Could "That happened" do harm? Should the real dangers be left out?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### 12. How long, how often, and in what order

**Where:** the trial itself, the results page and the list of trials.

- The game asks for 12, 15, 18, 22 and 26 seconds of staying in trials 1 to 5, and never more than about a minute.
- Three rounds count as a good visit. It then suggests coming back after 1, 2, 3, 5, 7 and 14 days.
- It suggests the next trial, but a new player can open the hardest one first.

> One round is a start. A few more while it's fresh teach you more. `src/app/views-trial.js:1431`

> You've gone into a hard one several times. This is a good place to stop, and to come back ‹tomorrow›. `src/app/views-trial.js:1427`

**Why we chose it:** short stays fit a phone game and are easy to repeat. Study sessions are far longer: 27 minutes on average in the heights trial [3]. The three rounds and the gaps are our guess.

**We ask:** could stays this short teach the wrong thing? Are the rounds and gaps sensible? Should later trials stay locked at first?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### 13. Everyday places first, with a horror mode as an option

**Where:** each of the nine fears has two versions of its place. An everyday one is the default: a park, a kitchen, a day clinic, a pool, a nature reserve, a city on a clear day, a tidy bedroom, bright small rooms, a day flight. The dark, moody one is "Horror mode", a switch that starts off.

![The two places for dogs: the meadow yard and the park](img/places.jpg)

> The five trials are the same in both. Horror looks and sounds grimmer; it doesn't teach you more. `src/app/places.js`

> A new place can feel stronger at first, even after a lot of practice. That's normal. `src/app/views-trial.js`

Players can also start at any of the five trials, including the hardest. If they skip ahead, the card says:

> This skips the easier ones. That's fine, and it will feel stronger. You can step out, or pick an easier one, at any moment. `src/app/views-trial.js`

**Why we chose it:** the everyday places are closer to real life, and some players want to reach the full trial quickly.

**We ask:** is it acceptable to offer horror mode at all, and is the name right? Is it acceptable to let a new player start at trial 5 with only that note? Are the bright places too easy for trials 4 and 5?

☐ Acceptable as it is   ☐ Change   Notes:

### 14. Words that may promise too much

**Where:** the list of trials, a lesson card, the explainer and the background notes.

> Five steps, in order, at your own pace. `src/app/views-trial.js:309`

> Watch the thing you fear do nothing much. Looking away skips the lesson. `src/app/progress.js:35`

> This is practice for curiosity and courage, not therapy. `src/app/views-journey.js:56`

> Exposure with a trained therapist helps many people. `src/phobia-info.js:102`

**Why we chose them:** to encourage people. Until 26 December 2026 these lines borrowed a therapist's authority: "the same path a therapist would walk with you", "is the medicine", "it's the same method therapists use", "often resolves it". The game calls itself practice, so we took those words out.

**We ask:** does anything left in the game still promise too much? How would you encourage someone without borrowing a therapist's authority?

☐ Keep   ☐ Change   ☐ Remove   Notes:

### 15. The game's own fear check

**Where:** "How is this fear in real life?": five questions about real life, each scored 0 to 4. Players who take it are asked again after trials 3 and 5.

> Out in real life, how much do you go out of your way to avoid it? `src/app/progress.js:256`

> When you do meet it, how strong is the fear at its peak? `src/app/progress.js:257`

> How strongly does your body react — heart, breath, sweat, freeze? `src/app/progress.js:258`

> How much does this fear limit your daily life — routes, places, plans? `src/app/progress.js:259`

> Right now, how convinced are you that meeting it would end badly? `src/app/progress.js:260`

The total is called "a whisper" (0 to 4), "audible" (5 to 9), "loud" (10 to 14) or "very loud" (15 to 20). When it falls, the game says:

> ‹4› lower than the first time (‹13› → ‹9›). That change happened in your life, not in the game. `src/app/progress.js:1213`

**Why we chose it:** we wrote it so that players could see a change. **It is not a validated measure.** Nobody has tested whether its answers are steady, whether it agrees with an established questionnaire, or what a change of 4 means. The four bands are a guess.

**We ask:** is it harmless as a private note to oneself? Should the bands and the last line go?

☐ Keep   ☐ Change   ☐ Remove   Notes:

<!-- pagebreak -->

## 4. For a Persian-speaking reviewer

The Persian text was written for this game and no clinician has read it. Please check these first, then anything else you like.

| English | Persian in the game | Right word? A better one? |
|---|---|---|
| A trauma behind a fear | ضربهٔ روحی پشتِ یک ترس | |
| Panic attacks | حملهٔ وحشت (پانیک) | |
| Seizures | تشنج | |
| Fainting | غش کردن | |

1. **Emergency numbers.** The Persian text gives 115 (ambulance), 123 (social emergency) and 1480 (Behzisti counselling). Are they right, open to everyone, and the best ones to give?
2. **"Learns nothing".** Does this sound harsher in Persian than in English?

> عقب رفتن زنگ خطر را زود ساکت می‌کند، ولی چیزی یادش نمی‌دهد. هر وقت آماده بودی برگرد. `src/i18n.js:2616`

3. **When to stop.** Is this clear and calm?

> برای تشنج، دردِ قفسهٔ سینه یا تنگیِ نفسی که خوب نمی‌شود به اورژانس (در ایران ۱۱۵) زنگ بزن. اگر ترس چند روز بدتر ماند یا جلوی زندگی‌ات را گرفت، پیشِ پزشک یا درمانگر برو. `src/i18n.js:3201`

4. **The informal "تو".** The game speaks to everyone this way. Is that right for this subject?

## 5. Anything else

What worries you most that we did not ask about?

&nbsp;

What would you tell a patient who asked you about this game?

&nbsp;

**Your name, role and today's date** (kept privately, never published without your written OK):

&nbsp;

## Sources

1. Wolitzky-Taylor and others, 2008. Review of 33 trials for specific phobia. *Abstract only.* [PubMed 18410984](https://pubmed.ncbi.nlm.nih.gov/18410984/)
2. Craske and others, 2014. Inhibitory learning approach to exposure. *Abstract only.* [PubMed 24864005](https://pubmed.ncbi.nlm.nih.gov/24864005/)
3. Freeman and others, 2018. Automated VR for fear of heights. [PMC6063994](https://pmc.ncbi.nlm.nih.gov/articles/PMC6063994/)
4. McMurtry and others, 2016. Needle fear, exposure and applied tension. [PMC4900415](https://pmc.ncbi.nlm.nih.gov/articles/PMC4900415/)
5. US National Weather Service, heat in cars. [weather.gov](https://www.weather.gov/safety/heat-children-pets)
6. New York City Transit, rules of conduct, 1050.9(d), August 2025. [mta.info](https://www.mta.info/document/54241)
7. Merck Manual, spider bites. [merckmanuals.com](https://www.merckmanuals.com/home/injuries-and-poisoning/bites-and-stings/spider-bites)
8. Healthdirect Australia, spider bites. [healthdirect.gov.au](https://www.healthdirect.gov.au/spider-bites)
9. VCA Animal Hospitals, tail wags. [vcahospitals.com](https://vcahospitals.com/ashford/know-your-pet/interpreting-tail-wags-in-dogs)
10. American Kennel Club, safety around dogs. [akc.org](https://www.akc.org/wp-content/uploads/2021/07/Safety-Around-Dogs-Parent-Guide-1.pdf)
11. NHS, what to do if someone has a seizure. [nhs.uk](https://www.nhs.uk/conditions/what-to-do-if-someone-has-a-seizure-fit/)
12. NHS, treatment for PTSD. [nhs.uk](https://www.nhs.uk/mental-health/conditions/post-traumatic-stress-disorder-ptsd/treatment/)
13. Guy's and St Thomas' NHS Trust, needle phobia. [guysandstthomas.nhs.uk](https://www.guysandstthomas.nhs.uk/health-information/needle-phobia-and-overcoming-your-fear)
14. East and North Hertfordshire NHS Trust, needle phobia. [enherts-tr.nhs.uk](https://www.enherts-tr.nhs.uk/wp-content/uploads/2022/06/Needle-phobia-v1-06.2022-web.pdf)
15. Epilepsy Society, photosensitive epilepsy. [epilepsysociety.org.uk](https://epilepsysociety.org.uk/about-epilepsy/epileptic-seizures/seizure-triggers/photosensitive-epilepsy)
16. W3C, three flashes or below threshold. [w3.org](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)
17. NHS, panic disorder. [nhs.uk](https://www.nhs.uk/mental-health/conditions/panic-disorder/)

The full list, with how much of each source we read, is in `9-sources.md`.
