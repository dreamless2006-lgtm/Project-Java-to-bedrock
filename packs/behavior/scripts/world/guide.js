// The Minepreggo guide book: an item that opens a chapter menu (a Bedrock addition; the mod
// documents itself through its wiki and GUIs). New players get one on their first join.

import { KIND_NAMES } from '../generated/kinds.js';
import { ItemStack, Player, system, world } from '@minecraft/server';
import { ActionFormData, ModalFormData } from '@minecraft/server-ui';
import { setSettings, settingsOf } from '../player/compat.js';
import { startBellyRub } from '../pregnancy/index.js';
import { runMobCommand } from '../mobs/commands.js';
import { runPregnancyCommand } from '../pregnancy/commands.js';
import { getRecord } from '../pregnancy/system.js';
import { forceBelly, forcePose, report, stopForcing } from './debug.js';

const GUIDE = 'minepreggo:guide_book';
/** A forced state started from the book lasts long enough to close the book and look (30 s). */
const BOOK_TICKS = 600;

/** @type {{ title: string, body: string, debug?: boolean, settings?: boolean, rub?: boolean }[]} */
export const CHAPTERS = [
  {
    title: 'Getting started',
    body:
      'Minepreggo adds pregnancy for your character and for four kinds of female mobs.\n\n' +
      '1. When you first join, choose a gender. Only a female character can become pregnant. You can keep your own skin or use the Minepreggo Alex skin (/scriptevent minepreggo:gender female, /scriptevent minepreggo:skin alex).\n' +
      '2. Drink a Potion of Impregnation (creative inventory, Items tab). 15 seconds later the pregnancy starts. Potion II to VI mean more babies (2-3, 4-5, 6-7, 8-9, 10).\n' +
      '3. Crouch to see your status on the action bar: phase, day, pregnancy health and what you feel.\n\n' +
      'The chest and belly show on your body in third person, and in first person when you look down.',
  },
  {
    title: 'Phases P0-P9',
    body:
      'A pregnancy lasts 50 Minecraft days in up to ten phases. One baby is born in P4; more babies mean a later birth (P5 to P9) and a bigger belly.\n\n' +
      'P0 and P1: the belly is flat, as in the mod (nothing to see yet). P2: a small bump (none yet on the monster creeper girl). P3: the belly shows and the baby starts to move. P4+: back pain after long walks, heavy walking. P7+: a big belly and hard kicks.\n\n' +
      'Sleeping through the night moves the pregnancy forward. A Potion of Pregnancy Acceleration skips 4 to 17 days at once; the Gradual one makes time run 120-600x faster for 3 minutes.',
  },
  {
    title: 'Symptoms and pains',
    body:
      'Cravings: eat the craved kind of food (sweet, salty, sour or spicy). Other food feeds you less until you do.\n' +
      'Lactation: use a glass bottle to fill it with breast milk, which cures effects.\n' +
      'Belly rubs (P3+): crouch and look down (or use \'Rub my belly\' in this book) to rub your belly, or let another player crouch and interact with an empty hand.\n\n' +
      'Morning sickness, fetal movements (P3+), contractions (last phase) and back pain come on their own. Spicy food is risky from P4. Getting hurt while weak harms the pregnancy; at 0 % it ends in a miscarriage.',
  },
  {
    title: 'Fetal movements',
    body:
      'From P3 the baby kicks now and then: you hear it, the action bar says so and the belly animates with the kick strength (I, II or III). Late in the pregnancy the kicks bulge out of the belly.\n\n' +
      'Every baby moves as what it is: a girl\'s own presses out a little foot, a hand and the round crown of its head; a zombie\'s reaching hand; a creeper\'s four square feet and its face; a slime\'s soft blobs and a little cube; an ender baby\'s long thin fingers and its band of eyes; a skeleton\'s bony fingers, its skull and its ribs; a goblin\'s claws and pointed ears; a bunny\'s long paw and ears; a spiderling\'s bent legs; a piglet\'s hooves and snout; a froglet\'s webbed foot; the furry girls\' puppies, kittens, lambs, dragons and chicks their own prints and heads.\n\n' +
      'In labor they move their own way too: a girl\'s baby turns head-down, its crown pressing low with every push and its feet pushing off the top; a zombie baby gropes and twitches; a creeper baby swells all over as if about to blow; a slime bounces; an ender baby teleports from spot to spot; a skeleton rattles; a goblin scrabbles with its claws; a bunny thumps; a spiderling skitters around; a piglet roots and trots; a froglet hops; a puppy digs; a kitten kneads; a lamb butts and kicks with both hooves; a dragon coils round; a chick pecks and scratches.\n\n' +
      'In a miscarriage the babies move one last time, each kind its own way, slowing and faltering until they are still.\n\n' +
      'Crossbreeding: when a litter\'s father is of another kind than the mother, her babies are crossbred. A monster of another kind (a zombie, skeleton, creeper, enderman, slime or piglin) standing next to a free female mob for a few seconds, a species Impregnation potion given to a girl of another kind, or a Potion of Crossbreeding (one for every kind) does it; a Potion of Crossbreeding drunk or given while pregnant crosses the babies she already carries, until her labor. Your own babies by a zombie, creeper, ender or slime father are crossbred too, and some mothers found pregnant in the wild carry a monster\'s. A crossbred belly moves with both natures: the pair shares the kicks out between them, each kick passing from one nature to the other at the pair\'s own rhythm, and each nature moves at the pair\'s own pace, so every mother-and-father combination moves its own way (a kitten carrying creeper-cross babies unlike a creeper carrying kitten-cross ones); every few seconds both natures clash and push out at once. Labor and a miscarriage mix both kinds\' movements the same way, again each combination its own. The father\'s kind shows around her now and then, both show at each birth, and each baby is born with both kinds in its lore.\n\n' +
      'Crossbred births: every father kind\'s birth is its own. A monster\'s litter kills its mother at the last baby, and a version of her of its kind takes her place a moment later, tinted with its colour and keeping its traits: a creeper\'s makes her belly explode (the blast hurts and throws back what stands near, but spares her owner and helper), a zombie\'s kills her and she rises again (stronger), a skeleton\'s bursts her into bones (faster), a slime\'s into slime (bouncier), an ender\'s takes her into the void (she teleports away when hurt, and her babies teleport into the nearest player\'s arms), a spider\'s cocoons her in webs (faster), a dragon\'s burns her up (fireproof, and each baby sets the monsters near on fire). The others end in gifts: a goblin\'s loot, a piglin\'s gold, a bunny\'s one baby more than she carried, a frog\'s hops, a puppy\'s pack blessed, a kitten\'s nine lives, a lamb\'s wool, a chick\'s feathers and eggs, a human father\'s gentle birth. Your own crossbred births come the same way, but you live through them, with the kind\'s traits for a while.\n\n' +
      'A Potion of Fetal Movement Inducement (I-III) brings a kick on at that strength, for you or for a pregnant mob you use it on.',
  },
  {
    title: "A belly's life",
    body:
      'The Measuring Tape (string, yellow dye, an iron nugget): use it on yourself or on a mother for her belly\'s girth, how many months along she is and how many babies she carries. The Womb Scanner (iron, a glass pane, redstone, copper): their heartbeats one by one, how many and of what kind (crossbred, or a little monster), and her belly glows in their colour a while; carry paper and it prints an Ultrasound Printout.\n\n' +
      'From P4 a belly is noisy: gurgles, squirms and thumps. Twins and more fight in there from P5, kicking hard, until a belly rub calms them. From P6 the babies talk: babbling first, then words, then whole sentences, each kind its own way. Food fills a belly past its needs and it bulges, digested a while later (crouch to feed a mother you tamed past full). A belly grown too big bursts a chestplate off, and a bath holds a belly up: the ache eases and the weight lifts.\n\n' +
      'Nursing: a mother with milk (late in a pregnancy, and after a birth) nurses a hungry baby. Use one you hold to cradle it at your breast, or give one to a mother you tamed and she nurses it in her arms and hands it back. A nursed baby is fed a while and grows up sooner.\n\n' +
      'The pony mothers (Pinkie Pie, Twilight Sparkle, Rainbow Dash, Rarity, Princess Cadance, Mrs. Cup Cake, Queen Chrysalis and the Bat Pony) carry foals, whose kicks press out as little hooves and foals\' heads; Queen Chrysalis\'s belly glows green.',
  },
  {
    title: 'Labor and birth',
    body:
      'When the last phase is complete your water breaks, then come pre-birth and birth. You cannot use items during labor.\n\n' +
      'During birth, tap sneak quickly to push. Each baby needs four bursts of quick taps; the action bar shows the progress. Every baby is born as an item in front of you. After the post-birth rest you recover for a while and lactate.',
  },
  {
    title: 'Other species',
    body:
      'Potions of Zombie, Creeper, Ender, Slime and Villager Impregnation give a litter of that species. The monsters themselves can do it too: zombies (8 hits), creepers (2), endermen (10) and slimes (6) that hit a female character get her pregnant with their species, and a zombie, creeper, enderman or slime that stands next to a free female mob of its kind for a few seconds gets her pregnant.\n\n' +
      'Zombie: you burn in daylight without a helmet. Creeper: dying from P3 on explodes. Ender: now and then the babies teleport you. Slime: the babies cushion your falls. Villager: nothing special.\n\n' +
      'Any pregnancy makes falls hurt more from P3, and dying from P3 on leaves a dead fetus per baby.\n\n' +
      'The babies also decide the diet: zombie babies crave brains (villager, illager and witch brains, and brain with chocolate, salt, hot sauce or sour brain), creeper babies activated gunpowder, ender babies ender slime jelly and chorus fruit, slime babies rotten flesh and spider eyes, each in the sweet, salty, sour and spicy variants. Those foods only agree with a mother carrying that species. Her milk is that species\' milk too.',
  },
  {
    title: 'Potions',
    body:
      'All potions are in the creative inventory (Items tab) and in Debug tools > Give items. Drink one, or use it on a female mob (her owner if she is tamed; anyone on a wild pregnant one).\n\n' +
      'Impregnation I-VI: pregnant 15 seconds later (the action bar counts down); more babies per level. Zombie, Creeper, Ender, Slime and Villager Impregnation: a litter of that species; on a mob only her own species works, another species\' potion hurts her.\n' +
      'Pregnancy Acceleration I-V: skips 7 % of the pregnancy per level at once. Gradual Pregnancy Acceleration I-V: the pregnancy runs 120-600x faster for 3 minutes.\n' +
      'Pregnancy Delay I-V: 7 % per level longer. Baby Duplication I-V: one more baby per level (10 at most), a later birth and a jump forward.\n' +
      'Pregnancy Healing: pregnancy health back to 100. Pregnancy Harming: -30 pregnancy health and a heart; at 0 the pregnancy ends in a miscarriage.\n' +
      'Pregnancy Resistance (8 or 16 min): hits no longer harm the pregnancy. Zero Gravity Belly (8 or 16 min): no slowdown and no extra fall damage. Metabolism Control (5 or 10 min, Strong = II): your saturation keeps refilling. Eternal Pregnancy: birth never comes until you drink milk.\n' +
      'Fetal Movement Inducement I-III: a kick of that strength (from P3).\n\n' +
      'A potion that cannot act says why instead of being wasted.',
  },
  {
    title: 'Preggo mobs',
    body:
      'Zombie girls, creeper girls, slime girls and ender women spawn like their vanilla cousins; some are already pregnant and cannot be tamed.\n\n' +
      'Tame one with her food: villager brain (dropped by villagers, illagers and witches you kill), activated gunpowder (redstone + gunpowder), refined chorus shards / ender slime jelly, or a stuffed mushroom.\n\n' +
      'Use a Potion of Impregnation on a tamed mob. Feed her when hungry or she turns savage. As her owner: feed the craved food, milk her with a glass bottle (P2+), crouch and interact with an empty hand when she is pregnant for her pregnancy menu (rub her belly, feel the baby, help her give birth). Acceleration and inducement potions work on her too. Birth happens on its own.',
  },
  {
    title: 'Jenny mod',
    body:
      'The Jenny Mod Java Port girls (Jenny, Bia, Slime, Luna, Galath, Allie, Manglelie, Bee, Kobold and Ellie) are part of this add-on and of its mob system. The scenes that can get them pregnant do: Doggy for Jenny and Slime, Prone Doggy for Bia, Sitting for Luna, Cowgirl and Threesome for Galath (Manglelie too), Reverse Cowgirl for Allie, the Bee scene, Mating for Kobold, Cowgirl and Missionary for Ellie. Oral and anal scenes do not.\n\n' +
      'The pregnancy is then the Minepreggo one: the belly grows with the phases on her dressed, undressed and scene bodies, the babies kick, and she gives birth. Every potion works on her too, and Debug tools > Nearest mob jumps her ahead.\n\n' +
      'The Jenny Bed (creative inventory, or Give items here) is for the Minepreggo females: place it, stand one of your tamed females within 5 blocks, use the bed and choose her. A 50 second scene follows and she comes out pregnant. A small house with a bed spawns now and then in forests and plains.\n\n' +
      'When she is already pregnant, her babies kick in bursts during a scene and, from P6, her belly tightens in contractions now and then: in the Jenny Bed scene and in the Jenny girls\' own scenes alike.\n\n' +
      'Crouch and use an empty hand on a pregnant female (your own tamed one, or any Jenny girl) for her pregnancy menu: Rub her belly (eases her need for belly rubs, the babies kick back), Feel the baby (they kick into your hands, and you count their heartbeats), and in labor Help her give birth: tap sneak to push with her, every baby is born into your arms, jump to stop.\n\n' +
      'Each Jenny girl has her own labor and birth: she bends over her belly in a contraction, crouches before the birth, lies back with her knees up to give birth, and her baby is hers (Jenny\'s Baby, Luna\'s Baby, ...); its head crowns between her legs with each push. Use a baby to cuddle it.\n\n' +
      'The Kobold lays eggs. Late in her pregnancy her Mating scene becomes an egg-laying scene: her belly hardens, and once her partner pulls back an egg slides out between her legs and she hands it to you; a second one follows, and any left come as you help her push. Place Kobold Eggs as a clutch (up to four, use an egg on it to add one): they crack over the next minutes, faster with a kobold nearby, and hatch into her baby.',
  },
  {
    title: "Jenny's Preggo Mobs",
    body:
      "Jenny's Zombie Girl, Jenny's Creeper Girl, Jenny's Slime Girl and Jenny's Ender Woman are curvy mobs of their own, beside the Preggo mobs: wider hips, thicker thighs, a fuller rounded bust that jiggles as she walks, and Jenny's own idle and walk. They spawn by day (the zombie and creeper girls in plains and forests, the slime girl in swamps and jungles, the ender woman in plains, deserts and the End), and three in ten are already pregnant.\n\n" +
      'Tame one with her treat (rotten flesh, gunpowder, a slime ball, chorus fruit or an ender pearl; any of them likes cake). Use a Potion of Impregnation on her and she is pregnant 15 seconds later: her round belly grows, her babies kick, and she gives birth the way one of the Jenny girls does. Crouch and use an empty hand on her while she is pregnant for her pregnancy menu.\n\n' +
      'Wahoo: crouch and use an empty hand on one you tamed (not yet pregnant) and choose a position, like the Jenny girls\' scenes: Doggy (on all fours, you behind her), Missionary (on her back, legs raised, you between them) or Sitting (sat back on her hands, you in front). The scene plays where she stands for 50 seconds and she comes out of it pregnant. She also takes the Jenny Bed.\n\n' +
      "Jenny's Monster Creeper Girl is the curviest of them, in a crop top and skirt: her Wahoo menu can undress and dress her (she undresses for her scenes on her own), and has her own scene, Navel: she lies back and you kneel at her side, at her navel, which pulses to the beat as her belly ripples; she comes out of it carrying a baby more. At full term (P9) or in labor it becomes her Navel Birth: her labor comes on at once and each baby crowns out of her navel, which opens wide with every push; with her last baby her belly bursts open at her navel in smoke and hearts. Her navel pops out with every kick. Her face is alive: she blinks, looks lustful in her scenes, pained in labor, worn out after the birth, sad after a loss, surprised by a hard kick, angry when savage.\n\n" +
      "Jenny's Monster Slime Girl has the same treatment: as curvy, her clothes to take off, her navel that pops with every kick, her Navel scene and her living face; she has no navel birth. Her jelly has no legs, so it stays still under her as she moves; she gives birth standing up on it, and her babies crown out of the front of her jelly. Every girl's babies crown where she gives birth: between her legs, at her navel or out of her jelly." +
      "\n\nThe Pokémon girls join them, the curviest of all (a big bust, a narrow waist, wide hips and thick thighs, in the Jenny mod's style) and with the same Wahoo positions: Gardevoir (the thickest of them, in a crop top and torn black leggings, her long gown open at the front; one in eight is a shiny, blue; in meadows, forests and plains; tamed with amethyst shards or sweet berries), Lucario (a black bikini; in taigas, mountains and forests; tamed with cooked beef or bones), Lopunny (as thick as Gardevoir, her long ears hanging down her back into clouds of cream fluff, in a white crop top and jeans; one in eight is a shiny, pink-furred, in black; in plains, forests and meadows; tamed with carrots) and Lycanroc, in one of her three forms (Midday in a blue bikini, Midnight in red, Dusk in black; in plains, savannas, mountains and taigas; tamed with cooked meat). Their heads are Pokédrock's own models where it is installed when the pack is built. Their Wahoo menu dresses and undresses them. The furry girls are as curvy, each with her kind's markings: the Wolf Girl (grey, silver hair, a black bikini; taigas, forests, mountains; bones or cooked beef), the Fox Girl (orange, black stockings and gloves, red lingerie; taigas and forests; sweet berries or cooked chicken), the Cat Girl (a ginger tabby, a pink bikini; plains, forests, jungles; fish), the Husky Girl (grey and white, her tail curled up her back, a red bikini; snowy places; bones or cooked mutton), the Sheep Girl (a cloud of wool, curled horns, hooves, a bell collar, a lavender bikini; plains, meadows, hills; wheat), the Raccoon Girl (her mask and ringed tail, a black top and denim shorts; forests and swamps; sweet berries or cookies), the Skull Wolf Girl (black fur, a skull for a face, a red hoodie and pants; dark forests and mountains; bones), the Dragon Girl (dark scales, pale belly plates, horns, wings, a purple bikini; the End, mountains, mesas; chorus fruit or golden apples), the Harpy Girl (pale gold feathers, great wings, black lingerie and stockings; mountains and meadows; seeds or melon) and the Bluebird Girl (blue, a crest and beak, a yellow bikini; deserts and savannas; seeds or berries). Their babies kick as their kind's marks pressing out of the belly instead of bumps: paw prints and puppy heads (the Cat Girl's kitten heads), the Sheep Girl's hoof prints and lamb heads, the Dragon Girl's claw prints and little dragon heads, the birds' tracks and chick heads.\n\n" +
      "Every Pokémon and furry girl has her Navel scene in her Wahoo menu, which at full term or in labor becomes her Navel Birth, her babies crowning out of her navel; her tail wags, her ears flick and her wings stir, all the more in her scenes. Use a chestplate on one you tamed and she wears that armor (leather to netherite: iron and gold guard her, diamond and netherite more); her Wahoo menu takes it off again. Their navels pop out with every kick, and their babies are their own.\n\n" +
      "Minepreggo × Pokédrock (a separate add-on, for SERP's Pokédrock with its 3D pack; put it above both): Pokédrock's own Gardevoir, Lucario, Blaziken, Nidoqueen and Greninja can be female (half of each kind; every Nidoqueen), with a bust and hips, and get pregnant like our mobs: use the potions on one you caught, or the Jenny Bed. Her belly grows on her own model, her babies kick, and she gives birth with her baby crowning; her babies are her kind's. It also keeps both add-ons' HUDs working together.",
  },
  {
    title: 'Other girls',
    body:
      'InsanityV women (Molten in the Nether, Daisy, Oxy, Stella, Enny): tamed with their treats, pregnant through the potions, each with her own kicks and a Jenny girl\'s birth. Skelly, the skeleton girl, carries a ribbed bone belly and gives birth by belly burst. The goblin, imp and bloatberry girls and the Minecraft Comes Alive women join the pregnancy system too. Three in ten of them spawn pregnant.\n\n' +
      "Girl Mob's girls are mobs of their own (Zombie Girl, Cow Girl, ...), the vanilla mobs untouched. Each has her belly shape and her way of giving birth: normally (standing, braced on her knees), through her navel (the enderman's kin, the evoker, the witch, the iron golem), by belly burst (the undead, the enderman, the creeper, the warden, the brute), or a breast pregnancy (the cow, pig, sheep and chicken girls: their breasts swell, the baby comes at the chest). Skeleton girls carry in a cage of their ribs. Late in it she waddles, a hand at her back and one on her belly.\n\n" +
      "Girl Mob's scene: hit an adult girl until a blow would kill her; she is defeated instead and lies on her back. Use her (On Board, not crouching) for the scene; crouch to get off and she gets up pregnant, at the strongest gradual acceleration. The bee, vex, cave spider and slime girls and babies never get pregnant.",
  },
  {
    title: 'Your children',
    body:
      "Every mother's babies are her own: Daisy's Baby, Skelly's Baby, the goblin girls', Jenny's Preggo Mobs', the villagers', a Mob Girl's, an Alliance Woman's... Use a baby to cuddle it.\n\n" +
      'Babies grow up. A Minecraft day after its birth, crouch and use the baby: it has grown up into your son or daughter, an adult in their mother\'s colours, with a name of their own, already tamed to you. Your grown children follow you (and catch up when you go far), defend you, attack what you attack and hunt the monsters around you with an iron sword. Use one to tell them to stay or follow, feed them bread or cooked food to heal them, and name them with a name tag. They are companions only: never pregnant, never in a scene.',
  },
  {
    title: 'Peoples',
    body:
      "The world's peoples live on their own. Every woman of the pregnancy system belongs to a species: Humans, Elves (few children, slow pregnancies), Dwarves, Orcs and goblins (litters, fast), Beastfolk (the furry and Pok\u00e9mon girls: litters), Undead and Monsterkin. Each settlement (a species in a stretch of land) decides once a day: to grow when few of them are left or many were lost, to keep steady, or to hold back when crowded, and its wild women's pregnancies follow.\n\n" +
      "A wild mother's baby is raised by her settlement: a day later a grown member of her people joins it, or sets out to found a settlement of its own when it is crowded. (Your own girls' babies are still yours.) Craft a Chronicle of Peoples from a book and a map to see the settlements near you and their days. World Alliance's kingdoms still make their own wars and alliances.",
  },
  {
    title: 'Passion',
    body:
      "Every scene (the Wahoo menu's, the Jenny Bed's) is yours to play: scroll your hotbar to set the pace (slots 1-3 soft, 4-6 hard, 7-9 pounding), and her heat builds with it, faster the harder (the action bar shows both). When it peaks she climaxes and the scene ends: inside, or pull out by holding slot 9 then.\n\n" +
      'Each girl is fertile two days in five (the scene tells you when she is): inside on a fertile day nearly always makes her pregnant, on other days only sometimes, and pounding at the end may bring twins.',
  },
  {
    title: '9 Months With Ellie',
    body:
      "Ellie lives on her own in the plains and meadows, and she wants a baby. Use her to meet her and hear her out; help her and she is yours (you get her phone). Take her to a doctor, any cleric villager: after her exam she is pregnant.\n\n" +
      'Each month of her pregnancy brings her month: her story for it, and you can spend the day with her (her belly eased). Use her phone for Ed\'s calls, her story so far and her Goblin Coins.\n\n' +
      "Goblin Coins: monsters you kill drop one now and then. Give Ellie all nine and the fertility goblins of Goblintopia come: she carries eight. After she gives birth, her ending (the goblins' one if they came), and her phone's gallery opens. Like the other girls she has her Wahoo menu, her clothes, the navel birth and armor.",
  },
  {
    title: 'Commands',
    body:
      'Operators can test everything with /scriptevent:\n' +
      'minepreggo:pregnancy start|potion|phase <n>|days <n>|labor|miscarry|accelerate <0-4>|induce <0-4>|pain <name>|symptom <name>|status|end\n' +
      'minepreggo:mob (nearest mob) status|start|potion|phase|labor|induce|feed|starve|...\n' +
      'minepreggo:gender female|male, minepreggo:skin custom|alex|steve\n' +
      'minepreggo:debug belly <0-9> shows that belly size on you and the nearest mob for 10 s; minepreggo:debug kick|birth forces the kicks or a birth.\n' +
      'minepreggo:guide gives this book again.\n\n' +
      'The Debug tools chapter of this book runs all of this with buttons.',
  },
  {
    title: 'Debug tools',
    body:
      'Buttons that give every potion and run the test commands on you and on the nearest female mob (within 16 blocks): show any belly size, force the kicks or a birth, start a pregnancy, jump to a phase, use any potion effect, start labor, see what the game renders from.',
    debug: true,
  },
  {
    title: 'Rub my belly',
    body: 'Rubs your belly for a while (from P3), like crouching and looking down at it.',
    rub: true,
  },
  {
    title: 'Settings',
    body: 'Actions & Stuff: your belly, its skin tone, and the belly-rub gesture.',
    settings: true,
  },
];

/** The belly's skin tones, in the order of player/compat.js (0 is the Alex belly of 0.6.0). */
const TONE_NAMES = ['Alex (default)', 'Light', 'Medium', 'Tan', 'Brown', 'Dark'];

/** The Settings page: what players with another player model (Actions & Stuff) see of her (player/compat.js). */
export function openSettings(/** @type {Player} */ player, /** @type {() => void} */ back) {
  const now = settingsOf(player);
  new ModalFormData()
    .title('Minepreggo settings')
    .label('Players whose game runs Actions & Stuff (or another pack with its own player model) cannot see this pack\'s pregnant body. They get the poses automatically; the belly needs your off-hand.')
    .toggle('Show my belly to them (held in my off-hand from P2; invisible to everyone else and to me in first person)', { defaultValue: now.belly === true })
    .dropdown('Skin tone of that belly', TONE_NAMES, { defaultValueIndex: now.tone })
    .toggle('Crouch and look down to rub my belly (turn off if Actions & Stuff sits you down instead; \'Rub my belly\' in this book always works)', { defaultValue: now.rubGesture })
    .label('Check: with Actions & Stuff on and pregnant, press F5 - you should see your belly.')
    .show(player)
    .then((response) => {
      if (response.canceled || !response.formValues || !player.isValid) return;
      // labels may or may not take a slot in formValues (undefined); the three answers are what is left
      const [belly, tone, rub] = response.formValues.filter((v) => v !== undefined);
      setSettings(player, { belly: !!belly, tone: Number(tone) || 0, rubGesture: !!rub });
      player.sendMessage({ translate: 'minepreggo.compat.saved' });
      back();
    });
}

/**
 * @typedef {object} DebugItem
 * @property {string} label
 * @property {(player: Player) => string} [run] what the button does; the result is shown
 * @property {DebugItem[]} [menu] a sub-menu instead
 */

const PHASES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
/** @param {(player: Player, phase: number) => string} action */
const phaseMenu = (action) => PHASES.map((n) => ({ label: `P${n}${n <= 1 ? ' (flat)' : n >= 7 ? ' (big)' : ''}`, run: (/** @type {Player} */ player) => action(player, n) }));

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const SPECIES = [['zombie', 'Zombie'], ['creeper', 'Creeper'], ['ender', 'Ender'], ['slime', 'Slime'], ['villager', 'Villager']];

/** Puts one `item` in the player's inventory (or drops it at her feet when it is full). */
export function giveItem(/** @type {Player} */ player, /** @type {string} */ item) {
  const leftover = player.getComponent('minecraft:inventory')?.container.addItem(new ItemStack(item, 1));
  if (leftover) player.dimension.spawnItem(leftover, player.location);
}

/** A button that gives one item. */
const giver = (/** @type {string} */ label, /** @type {string} */ item) => ({ label, run: (/** @type {Player} */ player) => (giveItem(player, item), `Given: ${label}.`) });
/** Buttons for a potion in strengths I..count. */
const strengths = (/** @type {string} */ label, /** @type {string} */ base, /** @type {number} */ count) =>
  Array.from({ length: count }, (_, n) => giver(`${label} ${ROMAN[n]}`, `minepreggo:${base}_${n}`));

/** @type {DebugItem[]} Every item of the add-on worth testing with. */
export const GIVE_MENU = [
  { label: 'Potion of Impregnation I-VI', menu: strengths('Potion of Impregnation', 'impregnation_potion', 6) },
  { label: 'Species impregnation potions I-VI', menu: SPECIES.map(([id, name]) => ({ label: `${name} Impregnation I-VI`, menu: strengths(`Potion of ${name} Impregnation`, `${id}_impregnation_potion`, 6) })) },
  { label: 'Potions of Crossbreeding', menu: Object.entries(KIND_NAMES).map(([kind, name]) => giver(`Crossbreeding: ${name}`, `minepreggo:crossbreeding_potion_${kind}`)) },
  { label: 'Belly tools', menu: [giver('Measuring Tape', 'minepreggo:measuring_tape'), giver('Womb Scanner', 'minepreggo:womb_scanner'), giver('Ultrasound Printout', 'minepreggo:scan_printout')] },
  { label: 'Pregnancy Acceleration I-V', menu: strengths('Pregnancy Acceleration', 'pregnancy_acceleration_potion', 5) },
  { label: 'Gradual Pregnancy Acceleration I-V', menu: strengths('Gradual Pregnancy Acceleration', 'gradual_pregnancy_acceleration_potion', 5) },
  { label: 'Fetal Movement Inducement I-III', menu: strengths('Fetal Movement Inducement', 'fetal_movement_inducer_potion', 3) },
  { label: 'Pregnancy Delay I-V', menu: strengths('Pregnancy Delay', 'pregnancy_delay_potion', 5) },
  { label: 'Baby Duplication I-V', menu: strengths('Baby Duplication', 'baby_duplication_potion', 5) },
  {
    label: 'Healing, Harming, Resistance, Zero Gravity, Metabolism, Eternal',
    menu: [
      giver('Pregnancy Healing', 'minepreggo:pregnancy_healing_potion'),
      giver('Pregnancy Harming', 'minepreggo:pregnancy_harming_potion'),
      giver('Pregnancy Resistance (8 min)', 'minepreggo:pregnancy_resistance_potion'),
      giver('Long Pregnancy Resistance (16 min)', 'minepreggo:long_pregnancy_resistance_potion'),
      giver('Zero Gravity Belly (8 min)', 'minepreggo:zero_gravity_belly_potion'),
      giver('Long Zero Gravity Belly (16 min)', 'minepreggo:long_zero_gravity_belly_potion'),
      giver('Metabolism Control (5 min)', 'minepreggo:metabolism_control_potion'),
      giver('Long Metabolism Control (10 min)', 'minepreggo:long_metabolism_control_potion'),
      giver('Strong Metabolism Control II', 'minepreggo:strong_metabolism_control_potion'),
      giver('Eternal Pregnancy', 'minepreggo:eternal_pregnancy_potion'),
    ],
  },
  giver('Jenny Bed', 'minepreggo:jenny_bed'),
  giver('Guide book', GUIDE),
];

/** @type {DebugItem[]} The Debug tools chapter. */
export const DEBUG_MENU = [
  { label: 'Give items (potions, this book)', menu: GIVE_MENU },
  { label: 'Show a belly size for 30 s (me + nearest mob)', menu: phaseMenu((player, n) => forceBelly(player, n, BOOK_TICKS)) },
  { label: 'Force fetal movement for 30 s', run: (player) => forcePose(player, 'kick', BOOK_TICKS) },
  { label: 'Force a birth push for 30 s', run: (player) => forcePose(player, 'birth', BOOK_TICKS) },
  { label: 'Stop forcing, show the real state', run: stopForcing },
  {
    label: 'My pregnancy',
    menu: [
      { label: 'Give me the female body', run: (player) => (getRecord(player).setGender('female'), 'Your character is female now.') },
      { label: 'Start a pregnancy (1 baby)', run: (player) => runPregnancyCommand(player, 'start 1') },
      { label: 'Start a pregnancy (3 babies)', run: (player) => runPregnancyCommand(player, 'start 3') },
      { label: 'Jump to a phase', menu: phaseMenu((player, n) => runPregnancyCommand(player, `phase ${n}`)) },
      { label: 'Induce kicks (III)', run: (player) => runPregnancyCommand(player, 'induce 2') },
      { label: 'Accelerate (potion IV)', run: (player) => runPregnancyCommand(player, 'accelerate 3') },
      { label: 'Delay (potion III)', run: (player) => runPregnancyCommand(player, 'delay 2') },
      { label: 'Duplicate babies (potion I)', run: (player) => runPregnancyCommand(player, 'duplicate 0') },
      { label: 'Heal the pregnancy', run: (player) => runPregnancyCommand(player, 'heal') },
      { label: 'Harm the pregnancy (-30)', run: (player) => runPregnancyCommand(player, 'harm') },
      { label: 'Start labor', run: (player) => runPregnancyCommand(player, 'labor') },
      { label: 'End the pregnancy', run: (player) => runPregnancyCommand(player, 'end') },
      { label: 'Cure potion effects', run: (player) => runPregnancyCommand(player, 'cure') },
      { label: 'Status', run: (player) => runPregnancyCommand(player, 'status') },
    ],
  },
  {
    label: 'Nearest mob',
    menu: [
      { label: 'Start a pregnancy (1 baby)', run: (player) => runMobCommand(player, 'start 1') },
      { label: 'Start a pregnancy (3 babies)', run: (player) => runMobCommand(player, 'start 3') },
      { label: 'Jump to a phase', menu: phaseMenu((player, n) => runMobCommand(player, `phase ${n}`)) },
      { label: 'Induce kicks (III)', run: (player) => runMobCommand(player, 'induce 2') },
      { label: 'Accelerate (potion IV)', run: (player) => runMobCommand(player, 'accelerate 3') },
      { label: 'Delay (potion III)', run: (player) => runMobCommand(player, 'delay 2') },
      { label: 'Duplicate babies (potion I)', run: (player) => runMobCommand(player, 'duplicate 0') },
      { label: 'Heal the pregnancy', run: (player) => runMobCommand(player, 'heal') },
      { label: 'Harm the pregnancy (-30)', run: (player) => runMobCommand(player, 'harm') },
      { label: 'Start labor', run: (player) => runMobCommand(player, 'labor') },
      { label: 'Feed her', run: (player) => runMobCommand(player, 'feed') },
      { label: 'End the pregnancy', run: (player) => runMobCommand(player, 'end') },
      { label: 'Status', run: (player) => runMobCommand(player, 'status') },
    ],
  },
  { label: 'What the game renders from (me + nearest mob)', run: (player) => report(player).join('\n') },
];


/**
 * Shows a debug menu; a button runs its action and shows the result, or opens its sub-menu.
 * @param {Player} player
 * @param {string} title
 * @param {DebugItem[]} items
 * @param {() => void} back what the last button does
 */
function openDebugMenu(player, title, items, back) {
  const menu = new ActionFormData().title(title).body('Choose an action.');
  for (const item of items) menu.button(item.label);
  menu.button('Back');
  menu.show(player).then((response) => {
    if (response.canceled || response.selection === undefined || !player.isValid) return;
    const item = items[response.selection];
    if (!item) return back();
    if (item.menu) return openDebugMenu(player, item.label, item.menu, () => openDebugMenu(player, title, items, back));
    let result = 'Done.';
    try {
      result = item.run?.(player) || result;
    } catch (error) {
      result = `Failed: ${error}`;
    }
    new ActionFormData()
      .title(item.label)
      .body(result)
      .button('Back')
      .show(player)
      .then((page) => {
        if (!page.canceled && player.isValid) openDebugMenu(player, title, items, back);
      });
  });
}

/** The Debug tools chapter. */
export function openDebugTools(/** @type {Player} */ player, /** @type {() => void} */ back) {
  openDebugMenu(player, 'Debug tools', DEBUG_MENU, back);
}

/** Puts a guide book in the player's inventory. */
export const giveGuide = (/** @type {Player} */ player) => giveItem(player, GUIDE);

/** @param {Player} player */
export function openGuide(player) {
  const menu = new ActionFormData().title('Minepreggo guide').body('Choose a chapter.');
  for (const chapter of CHAPTERS) menu.button(chapter.title);
  menu.show(player).then((response) => {
    if (response.canceled || response.selection === undefined) return;
    const chapter = CHAPTERS[response.selection];
    if (!chapter) return;
    if (chapter.debug) return openDebugTools(player, () => openGuide(player));
    if (chapter.settings) return openSettings(player, () => openGuide(player));
    if (chapter.rub) {
      const started = startBellyRub(getRecord(player));
      player.onScreenDisplay.setActionBar({ translate: started ? 'minepreggo.compat.rubbing' : 'minepreggo.compat.no_rub' });
      return;
    }
    new ActionFormData()
      .title(chapter.title)
      .body(chapter.body)
      .button('Back to chapters')
      .show(player)
      .then((page) => {
        if (!page.canceled && player.isValid) openGuide(player);
      });
  });
}

world.beforeEvents.itemUse.subscribe((event) => {
  if (event.itemStack.typeId !== GUIDE) return;
  event.cancel = true;
  const { source } = event;
  system.run(() => openGuide(source));
});

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn || player.getDynamicProperty('minepreggo:guide_given')) return;
  player.setDynamicProperty('minepreggo:guide_given', true);
  giveGuide(player);
});

// /scriptevent minepreggo:guide: the book again (lost, or joined before it existed).
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
  if (id !== 'minepreggo:guide' || !(sourceEntity instanceof Player)) return;
  giveGuide(sourceEntity);
  sourceEntity.sendMessage('[Minepreggo] Guide book given. Use it to read the chapters or to open the Debug tools.');
});
