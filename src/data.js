export const INGREDIENTS = {
  hops: { name: 'Wild Hops', prop: 'Hops', icon: '🌿', zone: 1, desc: 'Papery green cones that smell of pine and grapefruit. Climbs anything that stands still.' },
  barley: { name: 'Wild Barley', prop: 'Barley', icon: '🌾', zone: 1, desc: 'Golden, whiskery, and the honest backbone of every good beer.' },
  elderflower: { name: 'Elderflower', prop: 'Elderflower', icon: '🌼', zone: 1, desc: 'Creamy umbels with a scent like summer evenings.' },
  juniper: { name: 'Juniper Berries', prop: 'Juniper', icon: '🫐', zone: 2, desc: 'Blue-black, resinous, sharp. The forest in a berry.' },
  sprucetips: { name: 'Spruce Tips', prop: 'SpruceTips', icon: '🌲', zone: 2, desc: 'Bright lime-green new growth. Tastes like a citrus tree fell in love with a Christmas tree.' },
  chanterelle: { name: 'Chanterelles', prop: 'Chanterelle', icon: '🍄', zone: 2, desc: 'Golden trumpets hiding in the moss. Earthy, apricot-sweet.' },
  moonbloom: { name: 'Moonbloom', prop: 'Moonbloom', icon: '🌙', zone: 2, night: true, desc: 'Opens only by moonlight, and glows faintly while it does. Closed tight by day.' },
  edelweiss: { name: 'Edelweiss', prop: 'Edelweiss', icon: '❄️', zone: 3, desc: 'A woolly white star that only grows where the air is thin.' },
  gentian: { name: 'Gentian', prop: 'Gentian', icon: '💙', zone: 3, desc: 'Impossible blue. The root is bitter enough to wake the dead — brewers adore it.' },
  cloudberry: { name: 'Cloudberries', prop: 'Cloudberry', icon: '🍊', zone: 3, desc: 'Amber berries, tart as a cold morning.' },
};

export const BREWERIES = {
  b1: {
    name: 'The Almstube', sub: 'Meadow brewery · est. by Greta & Wim',
    locked: 'The door is barred. A chalk slate reads: “Closed until all three sheep are home in the fold.”',
    recipes: ['helles', 'radler'],
  },
  b2: {
    name: 'The Hollow Root', sub: 'Forest brewery · hidden under the oldest roots',
    locked: 'The door will not budge. A stone plate nearby is carved with a boulder — the lock wants weight.',
    recipes: ['dunkel', 'porter', 'weisse'],
  },
  b3: {
    name: 'The Gipfelstube', sub: 'Summit brewery · 2 000 m closer to the stars',
    locked: 'Frozen shut. Three bells are carved into the lintel. They must be rung in the right order.',
    recipes: ['gipfel'],
  },
};

export const RECIPES = {
  helles: { name: 'Wiesen Helles', style: 'Meadow lager', needs: { hops: 2, barley: 2 }, perk: 'Trail Legs', perkDesc: '+40% stamina. Hills feel shorter.', icon: '🍺', flavor: 'Crisp, grassy, gone too quickly.' },
  radler: { name: 'Holunder Radler', style: 'Elderflower shandy', needs: { elderflower: 2, hops: 1 }, perk: 'Light Feet', perkDesc: 'You both run 15% faster.', icon: '🍋', flavor: 'Half beer, half summer.' },
  dunkel: { name: 'Wacholder Dunkel', style: 'Juniper dark ale', needs: { juniper: 2, sprucetips: 1, barley: 1 }, perk: 'Warm Belly', perkDesc: 'The cold of the high snow no longer saps your stamina.', icon: '🍻', flavor: 'Like drinking a campfire, in the good way.' },
  porter: { name: 'Pfifferling Porter', style: 'Chanterelle porter (+ spent-grain dog biscuits)', needs: { chanterelle: 2, hops: 1 }, perk: 'Keen Nose', perkDesc: 'Biscuits! Your dog’s nose reaches twice as far and never tires.', icon: '🦴', flavor: 'Earthy and odd and somehow perfect.' },
  weisse: { name: 'Mondschein Weisse', style: 'Moonbloom wheat beer', needs: { moonbloom: 1, elderflower: 1, barley: 1 }, perk: 'Moon Eyes', perkDesc: 'Nights are bright as silver to you.', icon: '🌙', flavor: 'Pale, floral, faintly luminous. Probably fine.' },
  gipfel: { name: 'Gipfel Gold', style: 'Summit ale — the last recipe', needs: { edelweiss: 2, gentian: 1, cloudberry: 1, moonbloom: 1 }, perk: 'Summit Gold', perkDesc: 'Carry it to the summit cross. Drink it at sunrise.', icon: '🏔️', flavor: 'Tastes like the whole walk up.' },
};

export const PAGES = {
  p1: { title: 'Nailed to the trailhead sign', text: 'To whoever finds this — and to the dog who surely found it first.\n\nWe are Greta and Wim. Forty summers ago we walked into this valley with a border collie named Bramble and a foolish idea: that the best beer is the one you have to hike to.\n\nSo we built three little breweries where no road goes. The keys are simple: a good nose, good legs, and the patience to look twice.\n\nFollow the red-and-white blazes north. Trust your dog.\n\n— G.' },
  p2: { title: 'Tucked into the signpost', text: 'Bramble never once needed a map. The Almstube sits where the meadow smells of warm malt; she would lift her nose at this very signpost and be off like a shot.\n\nIf your companion is half the dog she was, just ask.\n\n(Wim says: mind the sheep. They wander. The Almstube keeps its door shut until all three are home in the fold. Rounding them up was Bramble’s favourite chore, and I suspect it will be your dog’s too.)' },
  p3: { title: 'Weighted under a stone by the gorge', text: 'The gorge bridge is Wim’s proudest invention and my least favourite.\n\nIt wants two stones stood upon at once — one carved for boots, one carved for paws.\n\n“Nobody should cross a mountain alone,” he says.\n\nHe is insufferable when he is right.' },
  p4: { title: 'Folded inside a hollow stump', text: 'In the forest we hid the Hollow Root so well that we lost it ourselves. Twice.\n\nFollow the smell of juniper smoke — ask the nose.\n\nAnd the door? Its lock is a stone plate that wants a heavier stone. There is a boulder waiting at the top of the old log chute. Give it a shove and let the mountain do the work.\n\nP.S. Some flowers in these woods only open by moonlight. Worth staying up for.' },
  p5: { title: 'Pinned beside the campfire', text: 'The Toll Gate. Wim’s joke: the toll is one stein, and the gatekeeper only works nights.\n\nHe left his lucky stein up on the rock ledge east of the fire, where only Bramble could ever climb. Point, and send your dog up.\n\nSet the stein in the niche by the gate. Then wait for the moon — the fire is a good place to wait.' },
  p6: { title: 'Dug out of the snow (slightly chewed)', text: 'If a dog dug this up: good dog. The very best dog.\n\nThe Gipfelstube opens to three bells, rung in the order we first heard them echo across the valley:\n\nFirst, where the water sleeps.\nThen, where the old tree stands.\nLast, beside the stone man.\n\nRing them wrong and they simply forget. Start again. The mountain is patient.' },
  p7: { title: 'On the Gipfelstube door', text: 'Our last recipe is not really ours. It belongs to the mountain:\n\nedelweiss, gentian, a cloudberry — and one flower that only opens by moonlight.\n\nBrew it. Carry it up to the cross. Drink it at sunrise with whoever walked up here beside you.\n\nThat is all the secret there is.' },
  p8: { title: 'Carved into the summit cross', text: 'G + W + B\n\n“The best beer is the one you had to hike to.\nThe best company is the one that hiked with you.”\n\nYou made it. Give the dog a scratch behind the ears from us.' },
};
export const PAGE_ORDER = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
