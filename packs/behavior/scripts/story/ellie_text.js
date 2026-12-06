// Ellie's story (scripts/story/ellie.js): a short placeholder of our own. A build made with
// "9 Months With Ellie" in vendor/ellie/ carries the game's own story here instead
// (tools/import-ellie.mjs, put in place by tools/build.mjs).
export const ELLIE = {
  /** @type {string[]} */ intro: [
    'Ellie lives on her own and keeps to herself.',
    'One morning she wakes up with one thought: she wants a baby.',
    'Ellie: Will you help me get to a doctor?',
  ],
  /** @type {string[]} */ exam: ['Ed: All done! Now we wait and see. Call me if you need anything.', 'Ellie: Thanks, doc!'],
  /** @type {string[][]} */ months: [
    ['Ellie: Huh... I think it worked.'], ['Ellie: It is really showing now.'], ['Ellie: None of my shirts fit anymore...'],
    ['Ellie: A warm bath would be nice.'], ['Ellie: Today was long. Let us just relax.'], ['Ellie: I am getting so heavy...'],
    ['Ellie: Let us go for a short walk.'], ['Ellie: Checkup today!'], ['Ellie: Any day now...'],
  ],
  /** @type {string[][]} */ calls: [['Ed: Hey, it is Ed! Just checking in. How are you doing?', 'Ellie: Doing fine!']],
  /** @type {string[]} */ goblins: ['A horde of little goblins appears around Ellie.', 'Goblin: You found all nine of our Goblin Coins! Enjoy the bounty of great fertility!', 'Ellie: WAIT!'],
  /** @type {string[]} */ endA: ['Ellie gave birth, and became a mother at last.'],
  /** @type {string[]} */ endB: ['Ellie gave birth to all of them, and became a mother many times over.'],
};
