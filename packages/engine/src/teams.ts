/** NFL team names as The Odds API spells them → short code shown in the app. */
export const TEAM_CODES: Record<string, string> = {
  'Arizona Cardinals': 'ARI',
  'Atlanta Falcons': 'ATL',
  'Baltimore Ravens': 'BAL',
  'Buffalo Bills': 'BUF',
  'Carolina Panthers': 'CAR',
  'Chicago Bears': 'CHI',
  'Cincinnati Bengals': 'CIN',
  'Cleveland Browns': 'CLE',
  'Dallas Cowboys': 'DAL',
  'Denver Broncos': 'DEN',
  'Detroit Lions': 'DET',
  'Green Bay Packers': 'GB',
  'Houston Texans': 'HOU',
  'Indianapolis Colts': 'IND',
  'Jacksonville Jaguars': 'JAX',
  'Kansas City Chiefs': 'KC',
  'Las Vegas Raiders': 'LV',
  'Los Angeles Chargers': 'LAC',
  'Los Angeles Rams': 'LAR',
  'Miami Dolphins': 'MIA',
  'Minnesota Vikings': 'MIN',
  'New England Patriots': 'NE',
  'New Orleans Saints': 'NO',
  'New York Giants': 'NYG',
  'New York Jets': 'NYJ',
  'Philadelphia Eagles': 'PHI',
  'Pittsburgh Steelers': 'PIT',
  'San Francisco 49ers': 'SF',
  'Seattle Seahawks': 'SEA',
  'Tampa Bay Buccaneers': 'TB',
  'Tennessee Titans': 'TEN',
  'Washington Commanders': 'WAS',
};

/** Short code for a team name, falling back to the first three letters. */
export const teamCode = (name: string): string => TEAM_CODES[name] ?? name.slice(0, 3).toUpperCase();

export type Conference = 'AFC' | 'NFC';
export type Division = 'East' | 'North' | 'South' | 'West';

export interface TeamInfo {
  code: string;
  /** "Chiefs" */
  nickname: string;
  /** "Kansas City" */
  market: string;
  conference: Conference;
  division: Division;
  /** Primary team colour, for badges. */
  color: string;
  /** Secondary colour, used for the badge text and accents. */
  accent: string;
}

// code, market, nickname, conference, division, primary, secondary
const INFO: [string, string, string, Conference, Division, string, string][] = [
  ['ARI', 'Arizona', 'Cardinals', 'NFC', 'West', '#97233F', '#FFB612'],
  ['ATL', 'Atlanta', 'Falcons', 'NFC', 'South', '#A71930', '#FFFFFF'],
  ['BAL', 'Baltimore', 'Ravens', 'AFC', 'North', '#241773', '#9E7C0C'],
  ['BUF', 'Buffalo', 'Bills', 'AFC', 'East', '#00338D', '#C60C30'],
  ['CAR', 'Carolina', 'Panthers', 'NFC', 'South', '#0085CA', '#101820'],
  ['CHI', 'Chicago', 'Bears', 'NFC', 'North', '#0B162A', '#C83803'],
  ['CIN', 'Cincinnati', 'Bengals', 'AFC', 'North', '#FB4F14', '#000000'],
  ['CLE', 'Cleveland', 'Browns', 'AFC', 'North', '#311D00', '#FF3C00'],
  ['DAL', 'Dallas', 'Cowboys', 'NFC', 'East', '#003594', '#869397'],
  ['DEN', 'Denver', 'Broncos', 'AFC', 'West', '#FB4F14', '#002244'],
  ['DET', 'Detroit', 'Lions', 'NFC', 'North', '#0076B6', '#B0B7BC'],
  ['GB', 'Green Bay', 'Packers', 'NFC', 'North', '#203731', '#FFB612'],
  ['HOU', 'Houston', 'Texans', 'AFC', 'South', '#03202F', '#A71930'],
  ['IND', 'Indianapolis', 'Colts', 'AFC', 'South', '#002C5F', '#A2AAAD'],
  ['JAX', 'Jacksonville', 'Jaguars', 'AFC', 'South', '#006778', '#D7A22A'],
  ['KC', 'Kansas City', 'Chiefs', 'AFC', 'West', '#E31837', '#FFB81C'],
  ['LV', 'Las Vegas', 'Raiders', 'AFC', 'West', '#000000', '#A5ACAF'],
  ['LAC', 'Los Angeles', 'Chargers', 'AFC', 'West', '#0080C6', '#FFC20E'],
  ['LAR', 'Los Angeles', 'Rams', 'NFC', 'West', '#003594', '#FFA300'],
  ['MIA', 'Miami', 'Dolphins', 'AFC', 'East', '#008E97', '#FC4C02'],
  ['MIN', 'Minnesota', 'Vikings', 'NFC', 'North', '#4F2683', '#FFC62F'],
  ['NE', 'New England', 'Patriots', 'AFC', 'East', '#002244', '#C60C30'],
  ['NO', 'New Orleans', 'Saints', 'NFC', 'South', '#D3BC8D', '#101820'],
  ['NYG', 'New York', 'Giants', 'NFC', 'East', '#0B2265', '#A71930'],
  ['NYJ', 'New York', 'Jets', 'AFC', 'East', '#125740', '#FFFFFF'],
  ['PHI', 'Philadelphia', 'Eagles', 'NFC', 'East', '#004C54', '#A5ACAF'],
  ['PIT', 'Pittsburgh', 'Steelers', 'AFC', 'North', '#FFB612', '#101820'],
  ['SF', 'San Francisco', '49ers', 'NFC', 'West', '#AA0000', '#B3995D'],
  ['SEA', 'Seattle', 'Seahawks', 'NFC', 'West', '#002244', '#69BE28'],
  ['TB', 'Tampa Bay', 'Buccaneers', 'NFC', 'South', '#D50A0A', '#FF7900'],
  ['TEN', 'Tennessee', 'Titans', 'AFC', 'South', '#4B92DB', '#0C2340'],
  ['WAS', 'Washington', 'Commanders', 'NFC', 'East', '#5A1414', '#FFB612'],
];

export const TEAMS: Record<string, TeamInfo> = Object.fromEntries(
  INFO.map(([code, market, nickname, conference, division, color, accent]) => [
    code,
    { code, market, nickname, conference, division, color, accent },
  ]),
);

/** Team details by full name or code. Unknown teams get a neutral grey badge. */
export function teamInfo(nameOrCode: string): TeamInfo {
  const code = TEAMS[nameOrCode] ? nameOrCode : teamCode(nameOrCode);
  return (
    TEAMS[code] ?? {
      code,
      market: nameOrCode,
      nickname: nameOrCode,
      conference: 'AFC',
      division: 'East',
      color: '#4B5563',
      accent: '#FFFFFF',
    }
  );
}

/** Same conference and division. */
export const isDivisional = (a: string, b: string): boolean => {
  const x = teamInfo(a);
  const y = teamInfo(b);
  return x.conference === y.conference && x.division === y.division;
};
