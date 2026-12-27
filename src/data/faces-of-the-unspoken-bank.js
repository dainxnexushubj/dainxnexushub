// Faces of the Unspoken — first 30 days, 60 original posts.
// Quotes and captions are Melvin's original words. Do not paraphrase.

export const FACES_BRAND = "faces-of-the-unspoken";
export const FACES_BRAND_BIO = "Unspoken words of the inner thoughts of the wise.";
export const FACES_CONTENT_IDENTITY = "Anonymous thoughts. Unfiltered truths. Different faces. One voice.";

const BASE_HASHTAGS = "#FacesOfTheUnspoken #UnspokenTruths #Wisdom #SelfRespect #Mindset";

function tags(extra) {
  return extra ? `${BASE_HASHTAGS} ${extra}` : BASE_HASHTAGS;
}

function bankPost(postNumber, pillar, expressionTag, quoteText, caption, extraTag) {
  const dayNumber = Math.ceil(postNumber / 2);
  const slot = postNumber % 2 === 1 ? "morning" : "evening";
  return {
    id: `fotu-bank-${String(postNumber).padStart(2, "0")}`,
    brand: FACES_BRAND,
    post_number: postNumber,
    day_number: dayNumber,
    slot,
    theme_style: slot === "morning" ? "silver" : "amber",
    expression_tag: expressionTag,
    pillar,
    quote_text: quoteText,
    caption,
    hashtags: tags(extraTag),
    source_type: "bank_original",
    platforms: ["tiktok", "instagram"],
    media_url: "",
    media_kind: "quote_card",
    status: "queued"
  };
}

export const FACES_OF_THE_UNSPOKEN_BANK = [
  bankPost(1, "Loyalty", "stoic", "Loyalty should be the starting point, especially when someone has given you no reason to question theirs.", "Loyalty isn't supposed to be a reward you earn by tolerating mistreatment.", "#Loyalty"),
  bankPost(2, "Loyalty", "firm", "Being family creates a bond. It doesn't create unlimited permission to disrespect someone.", "There's a difference between standing by your family and allowing your family to walk over you.", "#Loyalty"),
  bankPost(3, "Family", "reflective", "Family deserves consideration. But consideration should never mean abandoning your own self-respect.", "You can honor where you come from without accepting everything that comes with it.", "#Family"),
  bankPost(4, "Family", "resolute", "Sometimes the people you defend the most are the same people you have to defend from.", "Loyalty means something when it protects people, not when it protects bad behavior.", "#Family"),
  bankPost(5, "Respect", "stoic", "Respect shouldn't disappear just because someone isn't in the room to demand it.", "Character shows up when there's nobody around to correct you.", "#Respect"),
  bankPost(6, "Respect", "firm", "If you have something to say about somebody, have enough respect to say it to them.", "Talking behind someone's back is easy. Having an honest conversation takes character.", "#Respect"),
  bankPost(7, "Boundaries", "reflective", "Being understanding doesn't mean giving someone permission to keep crossing the same line.", "Compassion without boundaries can become self-neglect.", "#Boundaries"),
  bankPost(8, "Boundaries", "firm", "Some people only recognize your boundaries when they lose access to the things they were taking for granted.", "A boundary isn't an invitation to negotiate your dignity.", "#Boundaries"),
  bankPost(9, "Patterns", "observant", "One mistake deserves a conversation. A repeated pattern deserves your attention.", "Don't get so caught up in explanations that you stop observing behavior.", "#Patterns"),
  bankPost(10, "Patterns", "observant", "I've learned to pay attention to what keeps happening, not just what people say happened.", "Patterns have a way of telling the truth that explanations sometimes avoid.", "#Patterns"),
  bankPost(11, "Protecting Others", "gentle-strength", "Never make someone feel small just because you think they won't stand up for themselves.", "The way you treat someone with less power says a lot about your character.", "#Character"),
  bankPost(12, "Protecting Others", "resolute", "Sometimes standing up for someone means refusing to participate in the way they're being treated.", "You don't have to join a conversation just because everyone else is having it.", "#Character"),
  bankPost(13, "Loyalty Has Limits", "reflective", "Family comes with obligations, but even obligations have limits.", "Being related doesn't make every expectation reasonable.", "#Loyalty"),
  bankPost(14, "Loyalty Has Limits", "gentle-strength", "You can love somebody, wish them well, and still refuse to keep repeating the same cycle with them.", "Love doesn't require you to volunteer for the same hurt repeatedly.", "#Loyalty"),
  bankPost(15, "Intentions", "stoic", "Good intentions don't automatically make bad outcomes harmless.", "At some point, we have to take responsibility for what our actions actually do.", "#Accountability"),
  bankPost(16, "Intentions", "reflective", "An explanation can help me understand what happened. It doesn't automatically make what happened acceptable.", "Understanding and excusing are two different things.", "#Accountability"),
  bankPost(17, "Hypocrisy", "firm", "It's easy to recognize disrespect when you're the one receiving it. It's harder when you're the one giving it.", "Self-awareness starts when we apply our standards to ourselves.", "#SelfAwareness"),
  bankPost(18, "Hypocrisy", "firm", "Some people demand the consideration they rarely give.", "Before asking people to treat you differently, examine how you treat them.", "#SelfAwareness"),
  bankPost(19, "Convenience", "observant", "Pay attention to who remembers you when they don't need something.", "Relationships shouldn't only exist when they're convenient.", "#Relationships"),
  bankPost(20, "Convenience", "stoic", "Being useful to someone isn't the same as being valued by them.", "Learn the difference before you confuse access with appreciation.", "#Relationships"),
  bankPost(21, "Silence", "observant", "Silence doesn't always mean agreement. Sometimes it means someone is observing.", "Not every reaction needs to happen immediately.", "#Observation"),
  bankPost(22, "Silence", "resolute", "People can become so comfortable with your silence that they mistake it for acceptance.", "Choosing not to argue doesn't mean you didn't notice.", "#Observation"),
  bankPost(23, "Truth", "stoic", "The truth doesn't become less true because somebody doesn't like hearing it.", "Discomfort isn't proof that something is wrong.", "#Truth"),
  bankPost(24, "Truth", "reflective", "Sometimes the problem isn't that people don't understand what you're saying. It's that they don't want to consider it.", "You can explain yourself clearly and still not be received honestly.", "#Truth"),
  bankPost(25, "Judgment", "observant", "Before you decide who somebody is, take the time to understand what you're actually seeing.", "Assumptions are easy. Understanding takes effort.", "#Judgment"),
  bankPost(26, "Judgment", "gentle-strength", "Everybody has a story you haven't heard. That doesn't mean every action deserves an excuse.", "You can have empathy and still hold people accountable.", "#Judgment"),
  bankPost(27, "Character", "stoic", "Character isn't what you claim to be. It's what your decisions repeatedly show.", "Let your actions introduce you.", "#Character"),
  bankPost(28, "Character", "observant", "Watch how people treat others when there's nothing to gain and nothing to lose.", "That's when you get a clearer picture of what's underneath the presentation.", "#Character"),
  bankPost(29, "Self-Respect", "stoic", "Knowing your worth doesn't require you to convince everybody else of it.", "You don't need universal approval to have standards.", "#SelfRespect"),
  bankPost(30, "Self-Respect", "reflective", "Sometimes the most important person you need to stop disappointing is yourself.", "Self-respect is also about the promises you make to yourself.", "#SelfRespect"),
  bankPost(31, "Accountability", "resolute", "Growth begins when you stop making everybody else responsible for what you need to change.", "Accountability isn't comfortable, but it gives you somewhere to start.", "#Accountability"),
  bankPost(32, "Accountability", "firm", "You cannot demand honesty from everyone around you while avoiding it in the mirror.", "The hardest conversation can be the one you have with yourself.", "#Accountability"),
  bankPost(33, "Self-Control", "stoic", "Having something to say doesn't mean you have to say it in the heat of the moment.", "Control your response before your response controls the situation.", "#SelfControl"),
  bankPost(34, "Self-Control", "resolute", "Strength isn't always having the last word. Sometimes it's knowing when the conversation has reached its end.", "Not every argument deserves another minute of your life.", "#SelfControl"),
  bankPost(35, "Growth", "reflective", "Growth isn't becoming someone who never makes mistakes. It's becoming someone who takes responsibility for them.", "Progress requires honesty, not perfection.", "#Growth"),
  bankPost(36, "Growth", "gentle-strength", "Don't let what somebody did to you become the excuse for what you do to somebody else.", "Pain can explain behavior. It doesn't have to define it.", "#Growth"),
  bankPost(37, "Discipline", "stoic", "Your future is affected by the decisions you keep making when nobody is watching.", "Discipline is built in private long before anybody sees the results.", "#Discipline"),
  bankPost(38, "Discipline", "firm", "Wanting a better life and consistently choosing better actions are two different things.", "Eventually, your habits have to catch up with your ambitions.", "#Discipline"),
  bankPost(39, "Consequences", "observant", "Every decision has a consequence, including the decisions we convince ourselves don't matter.", "Small choices have a way of becoming big patterns.", "#Consequences"),
  bankPost(40, "Consequences", "reflective", "You can forgive someone without pretending their choices had no consequences.", "Forgiveness doesn't erase accountability.", "#Consequences"),
  bankPost(41, "Perspective", "reflective", "Sometimes you don't need a different situation. You need a different way of looking at it.", "Perspective won't fix everything, but it can change what you do next.", "#Perspective"),
  bankPost(42, "Perspective", "stoic", "Being right about what happened doesn't automatically make you right about how you handled it.", "Two things can be true at the same time. Examine both.", "#Perspective"),
  bankPost(43, "Relationships", "gentle-strength", "Love should make room for honesty, not make honesty feel dangerous.", "A relationship that cannot survive an honest conversation has something worth examining.", "#Relationships"),
  bankPost(44, "Relationships", "observant", "Don't confuse how long someone has been in your life with how well they treat you.", "History matters. So does the present.", "#Relationships"),
  bankPost(45, "Trust", "stoic", "Trust isn't built by promising you'll never disappoint someone. It's built by showing consistency.", "Let your behavior become something people don't have to question.", "#Trust"),
  bankPost(46, "Trust", "firm", "Once someone has to keep explaining why they deserve basic consideration, something is already wrong.", "Respect shouldn't be a recurring negotiation.", "#Trust"),
  bankPost(47, "Fatherhood", "resolute", "Being a father isn't just about being present. It's about making sure your children know they can count on you.", "Presence is a responsibility, not just a title.", "#Fatherhood"),
  bankPost(48, "Fatherhood", "gentle-strength", "I want my children to remember that they never had to question whether I was in their corner.", "The greatest legacy isn't what you leave behind. It's what you build into the people you love.", "#Fatherhood"),
  bankPost(49, "Protection", "gentle-strength", "Protecting somebody doesn't mean controlling their life. Sometimes it means giving them the security to become their own person.", "Real protection makes room for growth.", "#Protection"),
  bankPost(50, "Protection", "resolute", "Never let your pride become bigger than the responsibility you have to the people who depend on you.", "Love requires more than good intentions. It requires action.", "#Protection"),
  bankPost(51, "Appreciation", "reflective", "Don't wait until somebody's absence teaches you the value of their presence.", "Appreciate the people who consistently show up.", "#Appreciation"),
  bankPost(52, "Appreciation", "gentle-strength", "Some of the strongest people you'll ever meet are the ones who quietly carried responsibilities nobody noticed.", "Give people their flowers while they're here.", "#Appreciation"),
  bankPost(53, "Resilience", "reflective", "What happened to you is part of your story. It doesn't have to become the rest of it.", "Your past deserves acknowledgment, not permanent control over your future.", "#Resilience"),
  bankPost(54, "Resilience", "resolute", "Starting over doesn't mean you lost everything. Sometimes it means you finally understand what matters.", "Rebuilding can be an act of strength.", "#Resilience"),
  bankPost(55, "Identity", "stoic", "Don't become so focused on proving people wrong that you forget what you're trying to become.", "Build a life you're proud of, not just an argument you can win.", "#Identity"),
  bankPost(56, "Identity", "stoic", "Who you are when nobody is watching matters more than who you pretend to be when everybody is.", "Your identity is built through the choices nobody applauds.", "#Identity"),
  bankPost(57, "Observation", "observant", "Not everything deserves a reaction. But everything worth learning from deserves your attention.", "Observe. Understand. Decide. Then move accordingly.", "#Observation"),
  bankPost(58, "Observation", "observant", "The more you pay attention, the less you have to assume.", "Sometimes the answer was in the behavior all along.", "#Observation"),
  bankPost(59, "The Unspoken", "reflective", "Some thoughts are difficult to say because they force us to confront things we'd rather leave alone.", "That's where honest reflection begins.", "#TheUnspoken"),
  bankPost(60, "The Unspoken", "resolute", "Everybody has a voice. Not everybody has the courage to say what they actually think.", "This is Faces of the Unspoken. Different faces. Different perspectives. One purpose: to give words to the thoughts people keep to themselves.", "#TheUnspoken")
];

export function getBankPost(postNumber) {
  return FACES_OF_THE_UNSPOKEN_BANK.find((post) => post.post_number === postNumber) || null;
}
