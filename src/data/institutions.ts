/**
 * Schools known by a short name that carries no "University" or "College", and the schools marked
 * "top": a hand-written list for this extension, not a ranking anyone publishes. The plan's tier
 * ("a top law school") needs some list; Carnegie's is not licensed for commercial use, so this is
 * a short one of universities that national and world rankings have put near the top for years.
 * The owner may cut or extend it.
 */

/** A school known by a short name, as the detector looks for it. */
export interface KnownSchool {
  /** Every way it is written, as it is capitalised. */
  readonly names: readonly string[];
  /** Whether it is on the "top" list. */
  readonly isTopTier: boolean;
  /**
   * Whether the name is also an ordinary word or a place ("Brown", "Rice", "Cambridge"), so it
   * counts only after "at", "from", "to", "attend" and the like.
   */
  readonly needsSchoolContext: boolean;
}

/** The schools known by a short name. */
export const KNOWN_SCHOOLS: readonly KnownSchool[] = [
  { names: ["Harvard"], isTopTier: true, needsSchoolContext: false },
  { names: ["Stanford"], isTopTier: true, needsSchoolContext: false },
  { names: ["MIT"], isTopTier: true, needsSchoolContext: false },
  { names: ["Yale"], isTopTier: true, needsSchoolContext: false },
  { names: ["Princeton"], isTopTier: true, needsSchoolContext: true },
  { names: ["Caltech"], isTopTier: true, needsSchoolContext: false },
  { names: ["Columbia"], isTopTier: true, needsSchoolContext: true },
  { names: ["UChicago"], isTopTier: true, needsSchoolContext: false },
  { names: ["Penn", "UPenn"], isTopTier: true, needsSchoolContext: true },
  { names: ["Johns Hopkins"], isTopTier: true, needsSchoolContext: false },
  { names: ["Northwestern"], isTopTier: true, needsSchoolContext: true },
  { names: ["Duke"], isTopTier: true, needsSchoolContext: true },
  { names: ["Cornell"], isTopTier: true, needsSchoolContext: false },
  { names: ["U of T", "UofT"], isTopTier: true, needsSchoolContext: false },
  { names: ["Penn State", "Pennsylvania State"], isTopTier: false, needsSchoolContext: false },
  { names: ["Brown"], isTopTier: true, needsSchoolContext: true },
  { names: ["Dartmouth"], isTopTier: true, needsSchoolContext: true },
  { names: ["Berkeley", "UC Berkeley", "Cal"], isTopTier: true, needsSchoolContext: true },
  { names: ["UCLA"], isTopTier: true, needsSchoolContext: false },
  { names: ["UMich"], isTopTier: true, needsSchoolContext: false },
  { names: ["NYU"], isTopTier: true, needsSchoolContext: false },
  { names: ["Georgetown"], isTopTier: true, needsSchoolContext: true },
  { names: ["UVA"], isTopTier: true, needsSchoolContext: false },
  { names: ["Vanderbilt"], isTopTier: true, needsSchoolContext: false },
  { names: ["Rice"], isTopTier: true, needsSchoolContext: true },
  { names: ["Notre Dame"], isTopTier: true, needsSchoolContext: true },
  { names: ["Carnegie Mellon", "CMU"], isTopTier: true, needsSchoolContext: false },
  { names: ["Emory"], isTopTier: true, needsSchoolContext: false },
  { names: ["USC"], isTopTier: true, needsSchoolContext: false },
  { names: ["Oxford"], isTopTier: true, needsSchoolContext: true },
  { names: ["Cambridge"], isTopTier: true, needsSchoolContext: true },
  { names: ["LSE"], isTopTier: true, needsSchoolContext: false },
  { names: ["UCL"], isTopTier: true, needsSchoolContext: false },
  { names: ["ETH Zurich", "ETH"], isTopTier: true, needsSchoolContext: false },
  { names: ["McGill"], isTopTier: true, needsSchoolContext: false },
  { names: ["Tsinghua"], isTopTier: true, needsSchoolContext: false },
  { names: ["Georgia Tech"], isTopTier: true, needsSchoolContext: false },
  { names: ["UIUC"], isTopTier: true, needsSchoolContext: false },
  { names: ["Tufts"], isTopTier: false, needsSchoolContext: false },
  { names: ["Purdue"], isTopTier: false, needsSchoolContext: false },
  { names: ["Rutgers"], isTopTier: false, needsSchoolContext: false },
  { names: ["UNC"], isTopTier: false, needsSchoolContext: false },
  { names: ["UT Austin"], isTopTier: true, needsSchoolContext: false },
  { names: ["Juilliard"], isTopTier: true, needsSchoolContext: false },
  { names: ["UMass"], isTopTier: false, needsSchoolContext: false },
  { names: ["Howard"], isTopTier: false, needsSchoolContext: true },
  { names: ["Baylor"], isTopTier: false, needsSchoolContext: true },
  { names: ["Clemson"], isTopTier: false, needsSchoolContext: true },
  { names: ["Tulane"], isTopTier: false, needsSchoolContext: false },
  { names: ["Villanova"], isTopTier: false, needsSchoolContext: true },
  { names: ["Fordham"], isTopTier: false, needsSchoolContext: true },
  { names: ["Gonzaga"], isTopTier: false, needsSchoolContext: true },
  { names: ["Spelman"], isTopTier: false, needsSchoolContext: true },
  { names: ["Morehouse"], isTopTier: false, needsSchoolContext: true },
  { names: ["Virginia Tech"], isTopTier: false, needsSchoolContext: false },
  { names: ["Texas A&M"], isTopTier: false, needsSchoolContext: false },
  { names: ["ASU"], isTopTier: false, needsSchoolContext: false },
  { names: ["UCF"], isTopTier: false, needsSchoolContext: false },
  { names: ["BYU"], isTopTier: false, needsSchoolContext: false },
  { names: ["SDSU"], isTopTier: false, needsSchoolContext: false },
  { names: ["King's College London", "KCL"], isTopTier: false, needsSchoolContext: false },
];

/**
 * Full names on the "top" list, lower case with any leading "the", as the detector normalises a
 * school written out ("University of Michigan Law School" is looked up as "university of
 * michigan").
 */
export const TOP_TIER_FULL_NAMES: ReadonlySet<string> = new Set([
  "harvard university",
  "stanford university",
  "massachusetts institute of technology",
  "yale university",
  "princeton university",
  "california institute of technology",
  "columbia university",
  "university of chicago",
  "university of pennsylvania",
  "johns hopkins university",
  "northwestern university",
  "duke university",
  "cornell university",
  "brown university",
  "dartmouth college",
  "university of california, berkeley",
  "university of california berkeley",
  "university of california, los angeles",
  "university of california los angeles",
  "university of michigan",
  "new york university",
  "georgetown university",
  "university of virginia",
  "vanderbilt university",
  "rice university",
  "university of notre dame",
  "carnegie mellon university",
  "emory university",
  "university of southern california",
  "university of oxford",
  "oxford university",
  "university of cambridge",
  "cambridge university",
  "imperial college london",
  "london school of economics",
  "university college london",
  "university of toronto",
  "mcgill university",
  "tsinghua university",
  "peking university",
  "university of tokyo",
  "national university of singapore",
  "georgia institute of technology",
  "university of texas at austin",
  "university of illinois urbana-champaign",
  "university of washington",
  "yale law school",
  "harvard law school",
  "stanford law school",
  "harvard business school",
  "stanford graduate school of business",
  "wharton school",
  "juilliard school",
]);
