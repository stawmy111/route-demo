// Shared static data & pure calculation helpers (compatible with browser & Node tests)

export function rings(cat, land, sex) {
  if (cat === 'child') return land === 'rural' ? [[40, 0.5], [60, 0.7], [80, 2]] : [[50, 1.1], [80, 5], [90, 9.2]];
  if (cat === 'dementia') return land === 'rural' ? [[50, 1.2], [70, 3], [90, 8.8]] : [[50, 1.7], [70, 4], [90, 8.7]];
  if (cat === 'despondent') return [[50, 1], [70, 2.5], [90, 15]];
  if (cat === 'psych') return [[50, 1], [70, 3.7], [90, 12]];
  if (cat === 'learning') return [[40, 0.76], [60, 2.6], [80, 10]];
  return sex === 'f' ? [[25, 1], [50, 1.1], [75, 3]] : [[50, 3], [80, 6.1], [90, 9.5]];
}

export function km(a, b, c, d) {
  const r = Math.PI / 180;
  const x = (d - b) * r * Math.cos((a + c) * r / 2);
  const y = (c - a) * r;
  return Math.hypot(x, y) * 6371;
}

export function evaluateRisk(highCount, modCount) {
  if (highCount > 0 || modCount >= 4) {
    return {
      level: 'high',
      title: 'HIGH RISK (Indicative)',
      desc: 'Serious harm is very likely; immediate proactive response required.',
      actions: [
        'Notify supervisor immediately and consider Critical Incident protocols.',
        'Consider PolSA search, CCTV, ANPR, and urgent partner alerts.',
        'Confirm exigent/RIPA authority before requesting phone or financial data.'
      ]
    };
  }
  if (modCount >= 1) {
    return {
      level: 'medium',
      title: 'MEDIUM RISK (Indicative)',
      desc: 'Significant harm possible; active and measured response required.',
      actions: [
        'Assign investigator and set regular supervisor review times.',
        'Check hospitals, transit hubs, and safeguarding referrals.'
      ]
    };
  }
  return {
    level: 'low',
    title: 'LOW RISK (Indicative)',
    desc: 'No apparent immediate threat to life or severe harm based on selected triggers.',
    actions: [
      'Record enquiries and agree a review time with the informant.',
      'Check home address and known associates.'
    ]
  };
}

export const order = {
  child: ['building', 'travel', 'open'],
  dementia: ['travel', 'building', 'linear', 'open'],
  despondent: ['building', 'water', 'travel', 'trees'],
  psych: ['building', 'travel', 'open', 'trees'],
  learning: ['building', 'trees', 'travel', 'water'],
  adult: ['open', 'travel', 'building']
};

export const kinds = {
  building: { name: 'Buildings open to the public', q: ['["amenity"~"^(pub|cafe|fast_food|library|place_of_worship|hospital|community_centre|shelter)$"]', '["shop"~"^(supermarket|convenience)$"]'] },
  travel: { name: 'Transport points and paths', q: ['["highway"="bus_stop"]', '["railway"="station"]', '["highway"~"^(path|footway)$"]["name"]'] },
  water: { name: 'Water features', q: ['["natural"="water"]', '["waterway"~"^(river|canal)$"]'] },
  trees: { name: 'Woodland & forestry', q: ['["natural"="wood"]', '["landuse"="forest"]'] },
  open: { name: 'Parks & open ground', q: ['["leisure"~"^(park|common|recreation_ground)$"]', '["landuse"~"^(meadow|cemetery)$"]'] },
  linear: { name: 'Linear features', q: ['["waterway"~"^(ditch|stream)$"]', '["barrier"="hedge"]'] }
};

export const vulnerabilities = [
  { title: 'Dementia / Alzheimer’s', tag: 'High Exposure Risk', desc: 'Rapid disorientation; often walks in one direction until hitting a barrier.', risks: ['Hypothermia, dehydration, falls into ditches/water', 'Traffic collisions', 'May not respond when called'], chars: ['Check routes to former homes/workplaces', 'Search linear features (hedgerows, streams)', 'Re-search home and outbuildings'] },
  { title: 'Despondent / Suicide Risk', tag: 'Critical Life Risk', desc: 'Acute distress or suicidal intent; may actively avoid detection.', risks: ['Immediate self-harm/fatal risk', 'Phones off or vehicles used', 'Access to water, bridges, or seclusion'], chars: ['Prioritise water, woodland, elevated sites', 'Check ANPR, financial, and digital leads', 'Engage mental health/crisis teams'] },
  { title: 'Mental Illness', tag: 'Unpredictable Behaviour', desc: 'Psychosis, mania, or severe anxiety may impair judgment and trust.', risks: ['Missed medication', 'Exploitation or confrontation', 'Hiding from police'], chars: ['Check public buildings, hospitals, hubs', 'Use calm, low-stimulus approach', 'Verify community care contacts'] },
  { title: 'Child (1 to 16)', tag: 'Safeguarding Priority', desc: 'Behaviours differ sharply between young children and teenagers.', risks: ['CSE / CCE / county lines', 'Water/road accidents', 'Exposure'], chars: ['Younger: immediate home/garden/water check', 'Older: associates, transit, online leads', 'Coordinate with social care'] },
  { title: 'Learning Disability', tag: 'Vulnerability / Exploitation', desc: 'Reduced navigation or risk awareness under stress.', risks: ['Exploitation or deception', 'Road/weather hazards', 'Difficulty giving address'], chars: ['Check familiar routines, cafes, bus stops', 'Use plain, calm communication', 'Verify carer guidance'] },
  { title: 'Autism / Neurodivergence', tag: 'Sensory / Water Attraction', desc: 'Sensory overload and strong affinity for specific environments.', risks: ['Attraction to water', 'Non-response to name', 'Distress in crowds'], chars: ['Check water, quiet areas, special interests', 'Avoid sirens/strobes on approach', 'Ask carers for calming cues'] }
];

export const highFactors = [
  { id: 'rf_suicide', label: 'Immediate suicide / self-harm threat', note: 'Explicit intent, note, or access to means.' },
  { id: 'rf_child_young', label: 'Very young child / unable to care for self', note: 'Age under 10 or unable to protect self.' },
  { id: 'rf_dementia', label: 'Dementia / severe disorientation', note: 'Unlikely to navigate home safely.' },
  { id: 'rf_meds', label: 'Life-critical medication missing', note: 'Insulin, cardiac, epilepsy, or acute meds.' },
  { id: 'rf_weather', label: 'Severe weather / inadequate clothing', note: 'Cold, heat, flooding, or darkness.' },
  { id: 'rf_thirdparty', label: 'Credible threat from a third party', note: 'Abduction, domestic abuse, or serious crime.' }
];

export const modFactors = [
  { id: 'rf_character', label: 'Behaviour strongly out of character', note: 'No prior missing episodes.' },
  { id: 'rf_mental', label: 'Mental health condition / distress', note: 'Recent deterioration.' },
  { id: 'rf_exploit', label: 'Exploitation / CCE / CSE concerns', note: 'Grooming, county lines, coercion.' },
  { id: 'rf_substance', label: 'Alcohol or substance misuse', note: 'Impaired judgement or overdose risk.' },
  { id: 'rf_repeat', label: 'Escalating repeat missing episodes', note: 'Increasing frequency or duration.' },
  { id: 'rf_nofunds', label: 'No phone, money, or destination', note: 'Limited means to get help.' }
];

export const interviewSections = [
  { title: '1. Immediate Wellbeing & Safety', questions: [
    { id: 'q1', prompt: 'How are you feeling right now? Are you safe, injured, or in need of medical help?', hint: 'Assess immediate physical/mental health needs.' },
    { id: 'q2', prompt: 'Did anything happen while you were away that frightened you, hurt you, or made you feel unsafe?', hint: 'Screen for coercion or exploitation.' }
  ]},
  { title: '2. Push & Pull Factors', questions: [
    { id: 'q3', prompt: 'What was happening just before you left that made you want to go?', hint: 'Conflict, bullying, crisis, debt, etc.' },
    { id: 'q4', prompt: 'Was there someone or somewhere you were specifically going to?', hint: 'Associates, partners, or online contacts.' }
  ]},
  { title: '3. Locations, Travel & Associates', questions: [
    { id: 'q5', prompt: 'Where did you stay or spend your time while away, and how did you get there?', hint: 'Bus/rail routes, addresses, parks.' },
    { id: 'q6', prompt: 'Who were you with? Did anyone offer money, food, alcohol, drugs, or shelter?', hint: 'Screen for CSE / CCE / county lines.' }
  ]},
  { title: '4. Online & Future Prevention', questions: [
    { id: 'q7', prompt: 'Did you arrange to meet anyone via social media, gaming, or messaging apps?', hint: 'Follow safeguarding policy.' },
    { id: 'q8', prompt: 'What would help you feel safer so you do not feel the need to go missing again?', hint: 'Trusted adults, support services, safety plan.' }
  ]}
];
