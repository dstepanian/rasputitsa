// The people whose recordings are heard in the game. All were cut, cleaned and joined into loops for it.
const BY = 'https://creativecommons.org/licenses/by/', FREE = 'https://freesound.org/people/';
export const CREDITS = [
  ['UAZ engine', 'uaz469_inside_061015', 'savvah', '324132', '4.0'],
  ['Niva engine', 'sound of car', 'dobrymolodec', '187028', ''],
  ['GAZ-66 under load', 'accelerating', 'golovlev.sound', '331336', ''],
  ['GAZ-66 start and idle', 't_start1 (Dodge truck V8)', 'roscoetoon', '26814', '3.0'],
  ['Starter of the UAZ and the Niva', 'startCarMoskwich412', 'Zabuhailo', '173062', '4.0'],
  ['Handbrake', 'Käsijarru, henkilöauto / Handbrake, car (Lada 1500 Combi 1981)', 'YleArkisto', '316885', '4.0'],
  ['Gear lever', 'Reverse Gear Shift on 1990 Volvo 240 Sedan', 'j_soundeffects', '636521', '4.0'],
  ['Horn', 'Car Horn', 'iainmccurdy', '643125', '4.0'],
  ['Winch', 'SFX Electric ACtuator Under Load 1', 'mpuffenbarger', '683806', ''],
  ['Door and creaks', 'Squeaky Car Door', 'coltures', '262325', ''],
  ['Gravel', 'gravel road', 'seth-m', '341069', ''],
  ['Mud', 'MudSquelch', 'ahill86', '207142', ''],
];
const link = (href, t) => `<a href="${href}" target="_blank" rel="noopener">${t}</a>`;
export const creditsHtml = () => `<h2>Sound recordings</h2><p class="lead">The cars are real recordings from freesound.org, cut and joined into loops for this game. Wind, rain, river, birds and radio are made in code.</p><ul class="thanks">${CREDITS.map(([what, title, who, id, by]) => `<li><b>${what}</b><span>${link(`${FREE}${who}/sounds/${id}/`, title)} by ${who}, ${by ? link(`${BY}${by}/`, `CC BY ${by}`) : 'CC0'}</span></li>`).join('')}</ul><div class="btns"><button class="btn red" data-n data-first>Back</button></div>`;
