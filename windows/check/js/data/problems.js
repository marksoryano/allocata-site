/*
 * Technical problem and solution database.
 *
 * Each problem has a few follow-up questions and a list of rules that map
 * answers to a PRELIMINARY, EDUCATIONAL outcome. Outcomes never recommend
 * replacement automatically; they describe likely causes, the options a
 * homeowner can discuss with a professional, and when an inspection matters.
 *
 * Outcome fields:
 *   scope        "no_window_work" | "repair" | "improvement" | "inspection_needed" | "unknown"
 *   repairKey    key into REPAIR_COSTS used for the repair scenario, or null
 *                when a repair cost cannot be estimated without an inspection
 *   needs        what information is missing when repairKey is null
 *   reducesAirLeakage / addsStormPanel
 *                whether the repair scenario assumes a change in air leakage
 *                or conductive heat loss (shown to the user as assumptions)
 *   inspection   "optional" | "suggested" | "important"
 *
 * Content review: the explanations are general building-science guidance
 * written for this prototype. They need review by a qualified window or
 * building professional before production.
 */

const NOT_SURE = { id: "unsure", label: "I'm not sure" };

export const AFFECTED_QUESTION = {
  id: "affected",
  text: "About how many windows have this problem?",
  options: [
    { id: "one", label: "1" },
    { id: "two_three", label: "2–3" },
    { id: "four_six", label: "4–6" },
    { id: "seven_ten", label: "7–10" },
    { id: "more", label: "More than 10" },
    NOT_SURE
  ]
};

export const PROBLEMS = [
  {
    id: "foggy_glass",
    label: "Foggy glass",
    hint: "Mist, droplets or haze on the glass",
    questions: [
      {
        id: "where",
        text: "Where does the fog or condensation appear?",
        help: "Not sure? On a foggy day, wipe the inside of the glass, then the outside. Fog you can't wipe off from either side is between the panes.",
        options: [
          { id: "inside", label: "On the inside surface" },
          { id: "between", label: "Between the panes of glass" },
          { id: "outside", label: "On the outside surface" },
          NOT_SURE
        ]
      },
      {
        id: "frame",
        text: "Are the frame and the moving sash in good condition?",
        showIf: { where: ["between"] },
        options: [
          { id: "sound", label: "Yes, they look sound" },
          { id: "damaged", label: "No: rot, cracks or warping" },
          NOT_SURE
        ]
      }
    ],
    rules: [
      { when: { where: "inside" }, outcome: "fog_inside" },
      { when: { where: "outside" }, outcome: "fog_outside" },
      { when: { where: "between", frame: "damaged" }, outcome: "fog_between_damaged" },
      { when: { where: "between" }, outcome: "fog_between" },
      { when: { where: "unsure" }, outcome: "fog_unsure" }
    ]
  },
  {
    id: "cold_drafts",
    label: "Cold drafts",
    hint: "Moving air or chill near the window",
    questions: [
      {
        id: "where",
        text: "Where do you feel it most?",
        help: "On a windy day, hold the back of a slightly damp hand near the edges of the window. Moving air feels cool.",
        options: [
          { id: "sash", label: "Where the window opens or meets the frame" },
          { id: "frame", label: "Around the outside of the frame or trim" },
          { id: "glass", label: "Near the glass, but no moving air" },
          NOT_SURE
        ]
      },
      {
        id: "closes",
        text: "Does the window close and lock fully?",
        showIf: { where: ["sash"] },
        options: [
          { id: "yes", label: "Yes" },
          { id: "no", label: "No, it doesn't close or lock properly" },
          NOT_SURE
        ]
      }
    ],
    rules: [
      { when: { where: "sash", closes: "no" }, outcome: "draft_closing" },
      { when: { where: "sash" }, outcome: "draft_sash" },
      { when: { where: "frame" }, outcome: "draft_frame" },
      { when: { where: "glass" }, outcome: "draft_glass" },
      { when: { where: "unsure" }, outcome: "draft_unsure" }
    ]
  },
  {
    id: "water_leaks",
    label: "Water leaks",
    hint: "Water inside after rain, or stains",
    questions: [
      {
        id: "where",
        text: "Where does the water appear?",
        options: [
          { id: "sill", label: "At the bottom of the window (the sill)" },
          { id: "sides", label: "Along the sides of the frame" },
          { id: "above", label: "Above the window, on the wall or ceiling" },
          NOT_SURE
        ]
      },
      {
        id: "damage",
        text: "Do you see staining, peeling paint, soft material or mold around the window?",
        options: [
          { id: "yes", label: "Yes" },
          { id: "no", label: "No" },
          NOT_SURE
        ]
      }
    ],
    rules: [
      { when: { damage: "yes" }, outcome: "leak_damage" },
      { when: { where: "above" }, outcome: "leak_above" },
      { when: { where: "sill" }, outcome: "leak_sill" },
      { when: { where: "sides" }, outcome: "leak_sides" },
      { when: { where: "unsure" }, outcome: "leak_unsure" }
    ]
  },
  {
    id: "damaged_frames",
    label: "Damaged frames",
    hint: "Rot, cracks, warping or peeling",
    questions: [
      {
        id: "material",
        text: "What are your current window frames made of?",
        options: [
          { id: "wood", label: "Wood" },
          { id: "vinyl", label: "Vinyl" },
          { id: "aluminum", label: "Aluminum" },
          NOT_SURE
        ]
      },
      {
        id: "extent",
        text: "How widespread is the damage?",
        help: "Press gently on painted wood with a screwdriver tip: wood that feels soft or crumbles is likely rotted.",
        options: [
          { id: "local", label: "A small area, such as one corner or the sill" },
          { id: "wide", label: "Widespread, or on many windows" },
          NOT_SURE
        ]
      }
    ],
    rules: [
      { when: { material: "wood", extent: "local" }, outcome: "frame_wood_local" },
      { when: { material: "wood" }, outcome: "frame_wood_wide" },
      { when: { material: ["vinyl", "aluminum"], extent: "local" }, outcome: "frame_other_local" },
      { when: { material: ["vinyl", "aluminum"] }, outcome: "frame_other_wide" },
      { when: { material: "unsure" }, outcome: "frame_unsure" }
    ]
  },
  {
    id: "hard_to_operate",
    label: "Difficult to open or close",
    hint: "Sticking, sliding down, broken locks",
    questions: [
      {
        id: "symptom",
        text: "What happens?",
        options: [
          { id: "sticks", label: "It sticks or is hard to move" },
          { id: "falls", label: "It won't stay open, or slides down" },
          { id: "hardware", label: "A lock, crank or hinge is broken" },
          NOT_SURE
        ]
      },
      {
        id: "frame",
        text: "Is the frame visibly cracked, rotted or out of square?",
        options: [
          { id: "no", label: "No" },
          { id: "yes", label: "Yes" },
          NOT_SURE
        ]
      }
    ],
    rules: [
      { when: { frame: "yes" }, outcome: "op_frame" },
      { when: { symptom: "sticks" }, outcome: "op_sticks" },
      { when: { symptom: "falls" }, outcome: "op_balance" },
      { when: { symptom: "hardware" }, outcome: "op_hardware" },
      { when: { symptom: "unsure" }, outcome: "op_unsure" }
    ]
  },
  {
    id: "poor_insulation",
    label: "Poor insulation",
    hint: "Cold rooms, cold glass, high bills",
    questions: [
      {
        id: "glass",
        text: "What kind of glass do your windows have now?",
        help: "Look at the edge of the glass: a metal or foam strip between two layers means double-pane. Or hold a small light near the glass at night: two reflections suggest two panes.",
        options: [
          { id: "single", label: "Single pane" },
          { id: "double", label: "Double pane" },
          NOT_SURE
        ]
      },
      {
        id: "symptom",
        text: "What do you notice most?",
        options: [
          { id: "cold_glass", label: "Rooms feel cold near the windows" },
          { id: "drafts", label: "Drafts or moving air" },
          { id: "bills", label: "High heating bills in general" },
          NOT_SURE
        ]
      }
    ],
    rules: [
      { when: { symptom: "drafts" }, outcome: "ins_drafts" },
      { when: { glass: "single" }, outcome: "ins_single" },
      { when: { glass: "double" }, outcome: "ins_double" },
      { when: { glass: "unsure" }, outcome: "ins_unsure" }
    ]
  }
];

/* ------------------------------------------------------------------ */

const INSPECT_GENERAL = "A preliminary check like this can't see hidden damage. A qualified window professional can confirm the cause in person.";

export const OUTCOMES = {
  /* Foggy glass */
  fog_inside: {
    title: "Condensation on the inside surface",
    summary: "This usually happens when warm, humid indoor air meets cold glass. On its own, it doesn't mean the window has failed.",
    causes: ["High indoor humidity from cooking, showers, drying laundry or a humidifier", "Limited ventilation", "Very cold outdoor temperatures making the glass surface cold"],
    options: ["Use kitchen and bathroom exhaust fans, and lower humidifier settings", "Open blinds or curtains so room air can reach the glass", "If condensation is constant, or you see mold or water damage, have the window and the room's ventilation checked", "Better-insulating glass keeps the inner surface warmer, but humidity control usually comes first"],
    scope: "no_window_work", repairKey: "no_window_work", inspection: "optional"
  },
  fog_outside: {
    title: "Condensation on the outside surface",
    summary: "Outdoor condensation usually forms on cool, humid mornings when the outer glass is colder than the outdoor air's dew point. It is common with well-insulated glass and normally clears as the day warms.",
    causes: ["Cool, clear nights followed by humid mornings", "Well-insulated glass that keeps indoor heat from warming the outer pane"],
    options: ["Usually no action is needed", "If the fog doesn't clear during the day, check whether it is actually between the panes"],
    scope: "no_window_work", repairKey: "no_window_work", inspection: "optional"
  },
  fog_between: {
    title: "Fog between the panes",
    summary: "Fog trapped between the panes usually means the seal around the insulated glass unit has failed and moist air has entered. It can't be wiped away.",
    causes: ["Age and repeated heating and cooling of the seal", "Sun and weather exposure", "Water sitting in the bottom of the sash"],
    options: ["Replace just the sealed glass unit, keeping the frame, if the frame and sash are sound", "Some companies offer to defog or clean the unit. Results vary and the original seal and gas fill may not be restored", "Replace the whole window if other problems are present or you want different features"],
    scope: "repair", repairKey: "igu_replacement", inspection: "suggested"
  },
  fog_between_damaged: {
    title: "Fog between the panes, with frame damage",
    summary: "The seal of the glass unit has probably failed, and the frame or sash is also damaged. Whether a glass-only repair makes sense depends on how serious the frame damage is.",
    causes: ["Failed glass seal", "Water damage, rot or warping in the frame or sash"],
    options: ["Have the frame and sash inspected first", "If the frame can be repaired, glass-only replacement may still be possible", "If the frame can't be repaired, replacing the window is the usual alternative"],
    scope: "inspection_needed", repairKey: null, inspection: "important",
    needs: ["An inspection of the frame and sash to see whether the glass unit can be replaced on its own", "A repair quote, which you can enter later to compare"]
  },
  fog_unsure: {
    title: "We need to know where the fog is",
    summary: "The cause depends on which surface the condensation is on. Inside and outside condensation is usually harmless; fog between the panes usually means a failed seal.",
    causes: [],
    options: ["Try the wipe test: on a foggy day, wipe the inside of the glass, then the outside", "If you can't wipe it away from either side, it's between the panes", "You can come back and change your answer at any time"],
    scope: "unknown", repairKey: null, inspection: "optional",
    needs: ["Where the condensation appears (inside, outside or between the panes)"]
  },

  /* Drafts */
  draft_sash: {
    title: "Air leaking where the window opens",
    summary: "Drafts around the moving part of a window usually come from worn weatherstripping, or a sash that no longer closes tightly. These are often repairable.",
    causes: ["Worn, compressed or missing weatherstripping", "A sash that has shifted out of adjustment", "A lock that no longer pulls the sash tight"],
    options: ["Replace the weatherstripping", "Adjust the sash and the lock so they close tightly", "For older wooden windows, a restoration specialist can refit the sash"],
    scope: "repair", repairKey: "weatherstrip", reducesAirLeakage: true, inspection: "optional"
  },
  draft_closing: {
    title: "Drafts from a window that won't close fully",
    summary: "If a window doesn't close or lock properly, air will pass through the gap. The cause is often hardware or adjustment, but it can also be a distorted frame.",
    causes: ["Broken or misaligned lock or hinge", "Worn sash balances", "Frame distortion from settling or water damage"],
    options: ["Repair or replace the lock, hinge or balance", "Adjust the sash", "If the frame is distorted, an inspection can show whether repair is practical"],
    scope: "repair", repairKey: "hardware", reducesAirLeakage: true, inspection: "suggested"
  },
  draft_frame: {
    title: "Air leaking around the frame",
    summary: "Air that comes in around the outside of the frame often passes through the gap between the window and the wall. Sealing that gap is usually a repair rather than a reason to replace the window.",
    causes: ["Failed or missing caulk outside", "An unsealed gap behind the interior trim", "Gaps in the wall around the opening"],
    options: ["Reseal the exterior joints", "Remove the interior trim, seal the gap with a suitable low-expansion product and refit the trim", "If you replace the window, make sure the installer seals the opening, otherwise the leak can remain"],
    scope: "repair", repairKey: "sealing", reducesAirLeakage: true, inspection: "optional"
  },
  draft_glass: {
    title: "Chill near the glass without moving air",
    summary: "Feeling cold near a window without moving air is usually heat loss through the glass, not a leak. Cold glass cools the air next to it, which can feel like a draft.",
    causes: ["Heat loss through the glass by conduction", "Cool air sinking along cold glass"],
    options: ["Insulating curtains or cellular shades", "Interior or exterior storm panels", "Better-insulating glass, either a new glass unit or a new window"],
    scope: "improvement", repairKey: "storm_panel", addsStormPanel: true, inspection: "optional"
  },
  draft_unsure: {
    title: "We need to know where the draft is coming from",
    summary: "Drafts can come from the moving part of the window, from gaps around the frame, or from cold glass. Each has a different fix.",
    causes: [],
    options: ["On a windy day, hold the back of a slightly damp hand near the sash, the frame and the trim", "You can come back and change your answer at any time"],
    scope: "unknown", repairKey: null, inspection: "optional",
    needs: ["Where the draft is felt (sash, frame or glass)"]
  },

  /* Leaks */
  leak_damage: {
    title: "Water leak with visible damage",
    summary: "Staining, soft material or mold means water has been getting in for a while. Before choosing repair or replacement, the source needs to be found and any hidden damage checked.",
    causes: ["Blocked drainage, failed sealant or missing flashing around the window", "Water coming from the wall or roof above", "Damage hidden inside the wall"],
    options: ["Have the window and the wall around it inspected", "Fix the water source first: replacing a window doesn't stop water coming from somewhere else", "Address mold and damaged materials as part of the repair"],
    scope: "inspection_needed", repairKey: null, inspection: "important",
    needs: ["An inspection to find where the water enters and how far the damage goes", "A repair quote, which you can enter later to compare"]
  },
  leak_above: {
    title: "Water appearing above the window",
    summary: "Water that shows up at the top of a window often comes from above, such as the roof, the siding or the flashing over the window, not the window itself.",
    causes: ["Missing or failed flashing over the window", "Roof or gutter leaks", "Siding or wall leaks"],
    options: ["Find the source before working on the window", "A roofer or building-envelope specialist may be the right first call"],
    scope: "inspection_needed", repairKey: null, inspection: "important",
    needs: ["Where the water enters, which an inspection can find"]
  },
  leak_sill: {
    title: "Water at the bottom of the window",
    summary: "Water at the sill often means water isn't draining out of the window frame, or the seal under the window has failed.",
    causes: ["Blocked drainage holes in the bottom of the frame", "Failed sealant at the sill", "Missing or failed flashing under the window"],
    options: ["Clear the drainage holes and the tracks", "Reseal the sill joints", "If flashing is missing, the repair is larger and may involve the wall"],
    scope: "repair", repairKey: "leak_reseal", inspection: "suggested"
  },
  leak_sides: {
    title: "Water along the sides of the frame",
    summary: "Leaks along the sides usually come from failed sealant between the window and the wall, or from flashing problems.",
    causes: ["Failed exterior sealant", "Gaps between the frame and the siding", "Flashing problems"],
    options: ["Reseal the exterior joints", "Check the flashing and siding around the window", "If the source is in the wall, replacing the window alone may not stop the leak"],
    scope: "repair", repairKey: "leak_reseal", inspection: "suggested"
  },
  leak_unsure: {
    title: "We need to know where the water appears",
    summary: "Leaks at the sill, the sides and above the window usually have different causes. Knowing where the water shows up helps narrow it down.",
    causes: [],
    options: ["During or after rain, look at the sill, the sides of the frame and the wall above the window", "You can come back and change your answer at any time"],
    scope: "unknown", repairKey: null, inspection: "suggested",
    needs: ["Where the water appears"]
  },

  /* Frames */
  frame_wood_local: {
    title: "Localized damage in a wood frame",
    summary: "Rot limited to a small area, often the sill or a bottom corner, can often be repaired without replacing the window.",
    causes: ["Water sitting on the sill or bottom rail", "Paint or sealant that has failed and let water in"],
    options: ["Repair with epoxy consolidant and filler", "Replace the damaged section with new wood", "Repaint and reseal, and find out why water reached the wood"],
    scope: "repair", repairKey: "wood_repair", inspection: "suggested"
  },
  frame_wood_wide: {
    title: "Widespread damage in wood frames",
    summary: "When rot is widespread, repair may still be possible with a restoration specialist, but replacing the window is often considered too. How much sound wood remains decides which is practical.",
    causes: ["Long-term water exposure", "Paint and sealant that have failed over time", "A leak in the wall around the window"],
    options: ["Have the frames assessed by a window restoration specialist", "Compare a restoration quote with replacement", "Fix any water source so the problem doesn't return"],
    scope: "inspection_needed", repairKey: null, inspection: "important",
    needs: ["An assessment of how much of the frame can be saved", "A restoration quote, which you can enter later to compare"]
  },
  frame_other_local: {
    title: "Localized damage in a vinyl or aluminum frame",
    summary: "Small cracks or failed corner joints can sometimes be sealed, but vinyl and aluminum frames have fewer repair options than wood.",
    causes: ["Age and sun exposure", "Impact damage", "Failed corner welds or seals"],
    options: ["Seal small cracks and joints", "If the damage affects how the window seals or operates, replacement may be considered"],
    scope: "repair", repairKey: "sealing", inspection: "suggested"
  },
  frame_other_wide: {
    title: "Widespread damage in vinyl or aluminum frames",
    summary: "Warping, many cracks or corrosion in vinyl or aluminum frames are difficult to repair. Replacing the window is commonly considered.",
    causes: ["Heat and sun exposure", "Age", "Corrosion of aluminum frames"],
    options: ["Have the windows inspected to confirm the extent", "Compare repair options, if any, with replacement"],
    scope: "inspection_needed", repairKey: null, inspection: "important",
    needs: ["An inspection to see whether any repair is practical", "A repair quote, which you can enter later to compare"]
  },
  frame_unsure: {
    title: "We need to know the frame material",
    summary: "Repair options depend a lot on whether the frames are wood, vinyl or aluminum.",
    causes: [],
    options: ["Wood frames are usually painted or stained and feel like wood when tapped", "Vinyl is a smooth, hollow-sounding plastic; aluminum feels cold and metallic", "You can come back and change your answer at any time"],
    scope: "unknown", repairKey: null, inspection: "optional",
    needs: ["The frame material"]
  },

  /* Operation */
  op_frame: {
    title: "Operation problems with a damaged frame",
    summary: "If the frame is cracked, rotted or out of square, the sash may not move or seal properly. Whether the frame can be repaired decides the options.",
    causes: ["Rot or water damage", "Settling of the house", "Warping"],
    options: ["Have the frame inspected", "Repair the frame if practical", "Otherwise, compare with replacement"],
    scope: "inspection_needed", repairKey: null, inspection: "important",
    needs: ["An inspection of the frame", "A repair quote, which you can enter later to compare"],
    safety: true
  },
  op_sticks: {
    title: "A sticking window",
    summary: "Windows that stick are often painted shut, dirty in the tracks, swollen with humidity, or slightly out of adjustment. These are usually repairable.",
    causes: ["Paint sealing the sash to the frame", "Dirt or debris in the tracks", "Wood swelling in humid weather", "Worn or misaligned parts"],
    options: ["Clean the tracks and use a lubricant the window maker recommends", "Free painted-shut sashes carefully", "Have the sash adjusted"],
    scope: "repair", repairKey: "adjust_service", inspection: "optional", safety: true
  },
  op_balance: {
    title: "A window that won't stay open",
    summary: "Hung or sliding windows that drift down usually have worn or broken balances, the springs or cords that hold the sash up. These can usually be replaced.",
    causes: ["Worn spring or block-and-tackle balances", "Broken sash cords in older windows"],
    options: ["Replace the balances", "For older wooden windows, have the sash cords and weights repaired"],
    scope: "repair", repairKey: "sash_balance", inspection: "optional", safety: true
  },
  op_hardware: {
    title: "Broken hardware",
    summary: "Broken locks, cranks and hinges can usually be replaced if parts are available for your window.",
    causes: ["Wear", "Corrosion", "Force on stuck windows"],
    options: ["Replace the broken part", "If parts are no longer made, a specialist may find compatible parts"],
    scope: "repair", repairKey: "hardware", inspection: "optional", safety: true
  },
  op_unsure: {
    title: "We need a little more detail",
    summary: "Sticking, drifting and broken hardware have different fixes.",
    causes: [],
    options: ["Open and close the window slowly and note where it catches or what moves", "You can come back and change your answer at any time"],
    scope: "unknown", repairKey: null, inspection: "optional",
    needs: ["What happens when you open or close the window"], safety: true
  },

  /* Insulation */
  ins_drafts: {
    title: "Drafts making rooms feel cold",
    summary: "Air leakage around windows can make rooms feel colder. Sealing and weatherstripping are usually the first steps.",
    causes: ["Worn weatherstripping", "Gaps around the frame", "Sashes that don't close tightly"],
    options: ["Replace weatherstripping and adjust sashes", "Seal gaps around the frame", "A home energy assessment can measure air leakage across the whole house"],
    scope: "repair", repairKey: "weatherstrip", reducesAirLeakage: true, inspection: "optional"
  },
  ins_single: {
    title: "Single-pane glass",
    summary: "Single-pane glass loses heat much faster than double-pane glass. You can improve it with storm panels, or by replacing the windows.",
    causes: ["Heat loss through the glass by conduction", "Cold glass surfaces cooling the room air"],
    options: ["Add interior or exterior storm panels", "Use insulating window coverings", "Replace the windows with double- or triple-pane units"],
    scope: "improvement", repairKey: "storm_panel", addsStormPanel: true, inspection: "optional"
  },
  ins_double: {
    title: "Double-pane windows that feel cold",
    summary: "With double-pane glass already in place, upgrading the glass usually changes heat loss less than going from single to double pane. Heating bills depend on the whole house: insulation, air leakage and the heating system.",
    causes: ["Older double-pane glass without a low-E coating", "Air leakage around the window", "Heat loss elsewhere in the house"],
    options: ["Check and replace weatherstripping", "Consider a home energy assessment to see where heat is lost", "Compare with replacing the windows using the cost tools that follow"],
    scope: "repair", repairKey: "weatherstrip", reducesAirLeakage: true, inspection: "optional"
  },
  ins_unsure: {
    title: "We need to know your current glass",
    summary: "How much a window upgrade could help depends mostly on whether your current glass is single or double pane.",
    causes: [],
    options: ["Look at the edge of the glass for a spacer strip between two layers", "Or hold a small light near the glass at night and count the reflections", "You can come back and change your answer at any time"],
    scope: "unknown", repairKey: null, inspection: "optional",
    needs: ["Your current glass type (single or double pane)"]
  }
};

for (const [id, o] of Object.entries(OUTCOMES)) { o.id = id; o.inspectNote = INSPECT_GENERAL; }

export function getProblem(id) {
  return PROBLEMS.find(p => p.id === id) || null;
}

/** Questions currently visible for a problem, given the answers so far. */
export function visibleQuestions(problem, answers) {
  return problem.questions.filter(q => !q.showIf || Object.entries(q.showIf).every(([k, ids]) => ids.includes(answers[k])));
}

function matches(when, answers) {
  return Object.entries(when).every(([k, v]) => (Array.isArray(v) ? v.includes(answers[k]) : answers[k] === v));
}

/**
 * Resolve the preliminary outcome. Returns null until every visible question
 * (and the "how many windows" question) has an answer.
 */
export function assess(problem, answers) {
  if (!problem) return null;
  const qs = visibleQuestions(problem, answers);
  if (!qs.every(q => answers[q.id])) return null;
  if (!answers[AFFECTED_QUESTION.id]) return null;
  const rule = problem.rules.find(r => matches(r.when, answers));
  return rule ? OUTCOMES[rule.outcome] : null;
}

/** Facts from the assessment that pre-fill the "current windows" spec. */
export function prefillFromAnswers(problem, answers) {
  const out = {};
  if (!problem) return out;
  if (problem.id === "poor_insulation" && (answers.glass === "single" || answers.glass === "double")) out.glass = answers.glass;
  if (problem.id === "damaged_frames" && ["wood", "vinyl", "aluminum"].includes(answers.material)) out.frame = answers.material;
  if (problem.id === "cold_drafts" && (answers.where === "sash" || answers.where === "frame")) out.leakage = "some";
  if (problem.id === "poor_insulation" && answers.symptom === "drafts") out.leakage = "some";
  return out;
}
