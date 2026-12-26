import { sheaPlace } from './campus-shea-terrace.js?v=b7a';
const PLACE_DETAILS = {
  'way/420831421': {
    name: 'Xavier Hall',
    summary: 'Offices and advising for the School of Film and Television. The Ignatian Circle entrance has a red brick approach and an arched doorway.',
    aliases: ['Xavier Hall SFTV', 'SFTV advising'],
    officialUrl: 'https://sftv.lmu.edu/aac/advising/undergraduateadvising/',
    mapUrl: 'https://map.concept3d.com/?id=777#!m/512345',
    arrivalWalk: 'bluff', arrivalShot: 'XA-FRONT-WALK', arrivalLabel: 'View the Ignatian Circle entrance',
  },
  'way/420670244': {
    name: 'McCarthy Hall',
    aliases: ['J. Thomas McCarthy Hall'],
    summary: 'A four-story residence hall. A pink concrete courtyard leads to its arched doors and curved glazed lobby.',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/suites/mccarthy/',
    arrivalWalk: 'west-housing', arrivalShot: 'RM-MCC', arrivalLabel: 'View the courtyard arcade',
    campusRoute: { from: 'hannon', to: 'mccarthy-arcade', label: 'Walk from Hannon Library' },
  },
  'way/420670216': {
    name: 'Rains Hall',
    summary: 'A residence hall beside Meissner Field, with a curved courtyard lobby and a palm-lined approach. Along Leavey Road, green pergolas shade the lower window bays above a salmon-colored retaining wall.',
    arrivalWalk: 'west-housing',
    arrivalShot: 'RM-RAINS',
    arrivalLabel: 'View the courtyard entrance',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/suites/rains/',
  },
  'way/420670736': {
    name: 'Canisius House', aliases: ['Jesuit Community', 'Canisus House'],
    summary: 'The long bluff-side building in the Jesuit Community, behind the Hilton Center.',
    officialUrl: 'https://mission.lmu.edu/aboutus/sponsoringreligiouscommunities/jesuitcommunity/',
  },
  'way/420830640': {
    name: 'Casa Rodriguez', aliases: ['Jesuit Community', 'Casa Rodrigues'],
    summary: 'The smaller Jesuit Community building between Canisius House and Ignatian Commons.',
    officialUrl: 'https://mission.lmu.edu/aboutus/sponsoringreligiouscommunities/jesuitcommunity/',
  },
  'way/420830318': {
    name: 'Ignatian Commons', aliases: ['Jesuit Community', 'Ignation Commons'],
    summary: 'The Jesuit Community building facing Ignatian Circle, south of Xavier Hall.',
    arrivalWalk: 'jesuit-commons',
    arrivalLabel: 'Preview the arched entrance from Ignatian Circle',
    officialUrl: 'https://mission.lmu.edu/aboutus/sponsoringreligiouscommunities/jesuitcommunity/',
  },
  'way/420831181': {
    name: 'Daum Hall',
    summary: 'Daum Hall has tiled roofs, covered landings and divided windows. From Palm Quad, the outdoor path meets a shared aisle in Lot G.',
    arrivalWalk: 'daum-lot-g',
    arrivalLabel: 'Walk from Palm Quad past Daum Hall',
    aliases: ['Harry and Kathleen Daum Hall'],
    officialUrl: 'https://www.lmu.edu/resources/campusmaps/interactivewestchestercampusmap/',
  },
  'way/1077824464': {
    name: 'Hilton Center passage',
    summary: 'Covered passage between the two parts of the Hilton Center, with a glazed vault, a stair and a bridge at the north end. Opening hours are not known.',
    aliases: ['Hilton atrium', 'Hilton breezeway'],
    officialUrl: 'https://www.lmu.edu/resources/campusmaps/interactivewestchestercampusmap/',
  },
  'way/1077824463': {
    name: 'Central Plant · Hilton Center east wing',
    summary: 'Three service doors on Ignatian Circle lead to the Central Plant, in the east wing of the Hilton Center.',
    aliases: ['Central Plant', 'Facilities Management Central Plant'],
    officialUrl: 'https://admin.lmu.edu/fmp/howweoperate/',
  },
  'way/420830528': {
    name: 'Children’s Center',
    summary: 'The low buildings along Lot A were checked against campus map and aerial references. Much of the Fordham side is screened by trees.',
    aliases: ["Children's Center", 'Childrens Center'],
    officialUrl: 'https://map.concept3d.com/?id=777#!m/112277',
  },
  'way/420830972': {
    summary: 'Science and engineering building behind Doheny Hall. The east façade has an exterior steel stair.',
    arrivalWalk: 'east-annex-aisle',
    arrivalLabel: 'Walk the east parking approach',
    aliases: ['Del Rey Theatre'],
    officialUrl: 'https://cal.lmu.edu/north_hall',
  },
  'way/420830676': {
    summary: 'Low-rise annex behind Doheny Hall. LMU lists it as the home of the ROAR Network. Its east wall faces the compact parking row.',
    arrivalWalk: 'east-annex-aisle',
    arrivalLabel: 'Walk past the annex and parking',
    officialUrl: 'https://cal.lmu.edu/daum_hall_annex',
  },
  'way/420830758': {
    name:'South Hall',
    summary:'The low building south of the Research Annex and north of the Engineering Design Center. The east door has a short raised approach.',
    officialUrl:'https://map.concept3d.com/?id=777#!m/512336',
    arrivalWalk:'east-annex-aisle',
    arrivalLabel:'Walk past South Hall',
  },
  'way/420830613': {
    summary:'Research and teaching annex north of South Hall. A concrete ramp with metal handrails reaches its north entrance.',
    officialUrl:'https://cal.lmu.edu/research_annex',
    arrivalWalk:'east-annex-aisle',
    arrivalLabel:'See the exterior approach',
  },
  'way/420830462': {
    summary: 'The School of Film and Television soundstage has a low connector and a taller office wing next to Fitzpatrick Pavilion.',
    aliases: ['Communication Arts', 'SFTV soundstage', 'Mayer Theater'],
    arrivalWalk: 'arts-link',
    officialUrl: 'https://sftv.lmu.edu/aac/studentlife/spo/',
  },
  'way/420830132': {
    summary: 'Single-storey campus services building on Ignatian Circle with a raised Public Safety entrance and a separate south door.',
    aliases: ['Foley Annex', 'Public Safety'],
    arrivalWalk: 'foley-frontage',
    arrivalShot: 'FA-LANDING-3D',
    arrivalLabel: 'Walk to the Public Safety sidewalk',
    officialUrl: 'https://cal.lmu.edu/foley_annex',
  },
  'way/420831008': {
    name: 'Conrad N. Hilton Center for Business',
    summary: 'Exposed concrete, grouped recessed glazing and a rounded central entrance. The four-storey main building opened in 1995.',
    aliases: ['Hilton', 'Conrad Hilton', 'College of Business Administration'],
    campusRoute: { from: 'hannon', to: 'hilton-south', label: 'Walk from Hannon Library', view: { view: '3d' } },
    arrivalWalk: 'hannon-hilton',
    officialUrl: 'https://cal.lmu.edu/hilton_center_for_business',
  },
  'way/420830433': {
    name: 'Leavey Chapel',
    aliases: ['Chapel of Our Lady of Good Hope', 'Our Lady of Good Hope'],
    summary: 'A small chapel across Ignatian Circle from Burns Fine Arts. Its two tall stained-glass panels were designed by Isabel Piczek.',
    arrivalWalk: 'hughes-terrace',
    arrivalShot: 'LC-EAST-WALK',
    arrivalLabel: 'View the chapel from Ignatian Circle',
    officialUrl: 'https://mission.lmu.edu/chaplain/gracefulplaces/leaveychapel/',
  },
  'way/420831170': {
    summary: 'Low-rise Leavey Hall on Hughes Terrace, beside Leavey Chapel. The north entrance has a short outdoor stair under a timber canopy.',
    aliases: ['Leavey Center', 'Collins Center', 'Collins Faculty and Alumni Center'],
    arrivalShot: 'LV-COLLINS-E-WALK',
    arrivalWalk: 'hughes-terrace',
    campusRoute: { from: 'hughes-ignatian-walk', to: 'leavey-hall-outdoor', label: 'Walk from Ignatian Circle to the Leavey Hall sidewalk', view: { view: '3d' } },
    officialUrl: 'https://cal.lmu.edu/leavey_hall',
  },
  'way/420831404': {
    name: 'Mbongi Spot (Bird Nest)',
    summary: 'Community space on the north bluff, with a west outdoor apron reached from the marked Whelan Lane crossing.',
    campusRoute: { from: 'founders-forecourt', to: 'mbongi-west-apron', label: 'Show the marked Whelan Lane approach', view: { view: '3d' } },
    arrivalWalk: 'mbongi',
    aliases: ['Bird Nest', 'The Bird Nest', 'Mbongi Spot'],
    officialUrl: 'https://studentaffairs.lmu.edu/community/ethnicandinterculturalservices/mbongispot/aboutus/',
  },
  'way/420830481': {
    summary: 'Three-storey main wing, a glazed link and a named west portico. The campus walk stays outdoors along Alumni Mall.',
    aliases: ['Seaver', 'Frank R Seaver Science Hall'],
    campusRoute: { from: 'von-der-ahe-steps', to: 'seaver-mall', label: 'Show the Seaver Mall approach', view: { view: '3d' } },
    arrivalWalk: 'academic-core',
    officialUrl: 'https://newsroom.lmu.edu/administrative/seaver-classrooms-corridors-are-upgraded/',
  },
  'way/420829720': {
    name: 'Charles Von der Ahe Building',
    summary: 'Welcome Center and bookstore off Alumni Mall. The model shows the east stairs, glass lobby and visible roof arrays.',
    aliases: ['Von der Ahe', 'Welcome Center', 'Bookstore', 'Von der Ahe Library'],
    arrivalWalk: 'academic-core',
    officialUrl: 'https://tour.concept3d.com/share/WtHkaCkjP/stop/9',
  },
  'relation/6255315': {
    summary: 'Burns Fine Arts includes Laband Art Gallery, Kelly Student Art Gallery, Murphy Recital Hall and the open Dunning Courtyard.',
    aliases: ['Fine Arts', 'Murphy Recital Hall', 'Laband Art Gallery', 'Kelly Student Art Gallery', 'Dunning Courtyard'],
    campusRoute: { from: 'von-der-ahe-steps', to: 'fine-arts-east', label: 'Show the Fine Arts outdoor approach', view: { view: '3d' } },
    arrivalWalk: 'academic-core',
    officialUrl: 'https://cfa.lmu.edu/programs/music/program/facilities/burnsfineartscenter/',
  },
  'way/420830503': {
    summary: 'Three open pointed arches shelter the south doors. The east-side bell tower stands beside the chapel. LMU renovated the south entry stairs and forecourt in 2026.',
    aliases: ['Chapel'],
    campusRoute: { from: 'chapel', to: 'chapel-bluff', label: 'Show the Sculpture Garden route' },
    arrivalWalk: 'bluff',
    arrivalShot: 'CH-SW-PORTICO',
    arrivalLabel: 'View the south portico at eye level',
    officialUrl: 'https://cal.lmu.edu/sacred_heart_chapel',
  },
  'way/364867684': {
    summary: 'Built into the hillside. LeVecke Bridge links the fourth-floor entrance to the Leavey residences over LMU Drive.',
    aliases: ['U Hall', 'University', 'OneCard Office'],
    campusRoute: { from: 'university-bridge', to: 'leavey-bridge', label: 'Show LeVecke Bridge route' },
    arrivalWalk: 'bridge',
    arrivalLabel: 'Guided walk across LeVecke Bridge',
    officialUrl: 'https://cal.lmu.edu/university_hall',
  },
  'way/420670286': {
    summary: 'Four-story residence above the Bluff. The two main roof planes and the small turret use USGS point-cloud elevations.',
    aliases: ['O Malley', 'O’Malley'],
    arrivalWalk: 'tongva',
    arrivalLabel: 'Preview the Bluff walk by O’Malley',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/apartments/omalley/',
  },
  'relation/6252341': {
    summary: 'Four-story residence with an outdoor garden court. Its west and east wings stand at different roof elevations.',
    arrivalWalk: 'leavey',
    arrivalShot: 'LV4-PLAZA-ENTRY',
    arrivalLabel: 'Preview the south plaza entrance',
    campusRoute: { from: 'university-bridge', to: 'leavey-4-plaza-doors', label: 'Walk from University Hall', view: { view: '3d' } },
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/apartments/leavey4/',
  },
  'relation/6252342': {
    summary: 'Five-story residence with an indoor garden. The plaza view shows the exterior and outdoor route.',
    campusRoute: { from: 'university-bridge', to: 'leavey-5-plaza', label: 'Walk from University Hall', view: { view: '3d' } },
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/apartments/leavey5/',
  },
  'relation/6252343': {
    summary: 'Five-story residence with a lawn court to the north and a planted fountain court to the south.',
    campusRoute: { from: 'university-bridge', to: 'leavey-6-walk', label: 'Walk from University Hall', view: { view: '3d' } },
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/apartments/leavey6/',
  },
  'way/1377085429': {
    summary: 'Campus recreation center. The roof groups and open canopy are modeled separately from the lower walls.',
    aliases: ['Burns Rec', 'Swimming Pool'],
    campusRoute: { from: 'life-sciences', to: 'burns-rec', label: 'Show the Burns approach route', view: { view: '3d' } },
    officialUrl: 'https://cal.lmu.edu/burnsrec',
  },
  'way/1377085430': {
    summary: 'Home of LMU basketball and volleyball. The 2026 roof renewal is documented by LMU. The solar arrangement uses the available aerial reference.',
    aliases: ['Gersten', 'Arena'],
    arrivalWalk: 'athletics',
    arrivalLabel: 'Preview the athletics walk',
    campusRoute: { from: 'burns-rec', to: 'gersten', label: 'Show the Gersten approach route', view: { view: '3d' } },
    officialUrl: 'https://lmulions.com/sports/2018/5/29/school-bio-gersten-html.aspx',
  },
  'way/1372589054': {
    name: 'Drollinger Family Stage',
    summary: 'Permanent open-air theater at Lawton Plaza with sloped aluminum cladding, sixteen slim supports and an exposed cellular steel ceiling.',
    heightText: 'Canopy top ≈ 7.3 m',
    heightSource: 'SOM design height and USGS 3DEP B23 roof returns',
    arrivalWalk: 'lawton-crossing',
    arrivalShot: 'ST-ROOF-VIEW',
    arrivalLabel: 'See the stage from Lawton Plaza',
    officialUrl: 'https://www.som.com/projects/loyola-marymount-university-drollinger-family-stage/',
  },
  'way/420670217': {
    summary: 'Three-level library on the bluff. The curved facade, glazed bands and entry overhang are based on the university’s photos and plaza panoramas.',
    aliases: ['Hannon', 'Library', 'WHH'],
    officialUrl: 'https://library.lmu.edu/aboutthelibrary/',
    heightSource: 'County/OSM · City estimate ≈ 16.8 m',
    campusRoute: { from: 'university-bridge', to: 'hannon', label: 'Walk here from University Hall', view: { view: '3d' } },
    arrivalWalk: 'hannon',
  },
  'way/420830771': {
    name: 'Lions Cage',
    aliases: ['Baseball Lion Cage', 'Cruz Lions Cage'],
    summary: 'LMU baseball training building beside Page Stadium’s right-field line.',
    officialUrl: 'https://lmulions.com/sports/2018/5/29/school-bio-page-html.aspx',
    mapUrl: 'https://map.concept3d.com/?id=777#!m/112268',
    heightSource: 'USGS B23 · roof high edge ≈ 51.53 m NAVD88',
  },
  'lmu/pereira-annex': {
    aliases: ['Coastal Research Institute', 'Engineering Annex', 'Pereira Annex'],
    summary: 'The low, signed Coastal Research Institute annex near the northeast wing of Pereira Hall.',
    officialUrl: 'https://map.concept3d.com/?id=777#!m/512329',
    heightSource: 'USGS B23 · roof median ≈ 50.93 m NAVD88',
  },
  'way/420831011': {
    aliases: ['Facilities office', 'Facilities Management and Planning'],
    summary: 'Two-storey office on the south side of Facilities Lane, opposite East Hall.',
    officialUrl: 'https://map.concept3d.com/?id=777#!m/512309',
  },
  'way/420831027': {
    aliases: ['Craft Shops'],
    summary: 'Low workshops south of the Facilities Management office.',
    officialUrl: 'https://map.concept3d.com/?id=777#!m/512311',
  },
  'way/420831293': {
    aliases: ['Facilities Transportation'],
    summary: 'The southern low building of the Facilities Management precinct.',
    officialUrl: 'https://map.concept3d.com/?id=777#!m/512312',
  },
  'way/420830479': {
    summary: 'The former Gersten Annex has a lower weight-room wing and a taller classroom and locker-room wing. Modeled from the published plans and roof returns.',
    aliases: ['Lions Annex', 'Gersten Annex', 'Athletic Center'],
    officialUrl: 'https://lmulions.com/sports/2018/5/29/school-bio-LAC-html.aspx',
  },
  'way/420829717': {
    name: 'St. Robert’s Hall',
    aliases: ['Saint Roberts', 'St Roberts', 'Central Campus', 'Regents Terrace', 'Alumni Mall'],
    summary: 'Alongside Regents Terrace and Sunken Garden. The campus walk follows the lawn path, terrace steps and Alumni Mall to Loyola Boulevard.',
    campusRoute: { from: 'chapel', to: 'alumni-flags', label: 'Show the Alumni Mall route', view: { view: '3d' } },
    arrivalWalk: 'mall',
    arrivalLabel: 'Walk from the Chapel to the flagpoles',
    officialUrl: 'https://cal.lmu.edu/st_roberts_hall',
    mapUrl: 'https://map.concept3d.com/?id=777#!m/512337',
  },
  'way/420829714': {
    summary: 'Student center beside Regents Terrace. The Lion’s Den opens onto its north court. The Lair reopened in October 2026, with its main entrance in the interior hall and a dedicated dining terrace along Palm Walk.',
    aliases: ['The Lair', 'Lion’s Den', 'Malone'],
    campusRoute: { from: 'chapel', to: 'malone', label: 'Show the outdoor approach to Malone', view: { view: '3d' } },
    officialUrl: 'https://cal.lmu.edu/malone_student_center',
    mapUrl: 'https://map.concept3d.com/?id=777#!m/512325',
  },
  'way/420829712': {
    summary: 'Theatre Arts building housing Strub Theatre and the Virginia Barnelle Theatre. Its pointed exterior arcades overlook Foley Pond and the circle-paved terrace.',
    arrivalWalk: 'arts-link',
    arrivalShot: 'FOLEY-SOUTHWEST-COURT',
    arrivalLabel: 'View the Foley Pond arcade',
    aliases: ['Foley Center', 'Strub Theatre', 'Barnelle Theatre', 'Foley Pond'],
    officialUrl: 'https://cfa.lmu.edu/programs/theatrearts/program/facilities/foleybuilding/',
  },
  'lmu/fitzpatrick-pavilion': {
    summary: 'Four-story SFTV building with open galleries behind an aluminum sun screen. The outline and roof are interpreted from public campus material and lidar.',
    aliases: ['SFTV', 'Alumni Mall and SFTV Pavilion', 'Fitzpatrick Pavilion', 'HFP', 'Film and Television'],
    arrivalWalk: 'mall',
    arrivalLabel: 'Preview the walk along Alumni Mall',
    officialUrl: 'https://sftv.lmu.edu/aboutus/campus/howardbfitzpatrickpavilion/',
  },
  'lmu/broccoli-theater': {
    summary: 'Screening theater fronting Fitzpatrick Pavilion. The lower metal-clad volume has a planted terrace above.',
    aliases: ['Broccoli', 'Broccoli Theatre', 'Film screening'],
    campusRoute: { from: 'sftv-covered-walk', to: 'broccoli-north-patio', label: 'Show the walk from Fitzpatrick Pavilion', view: { view: '3d' } },
    officialUrl: 'https://cal.lmu.edu/broccoli_theater',
  },
  'way/420830500': {
    name: 'Founders Pavilion',
    aliases: ['Founders', 'North Quad'],
    summary: 'North Quad student services pavilion with a tilted oval metal roof and a west forecourt.',
    campusRoute: { from: 'chapel', to: 'founders-west-doors', label: 'Show the route from the Chapel', view: { view: '3d' } },
    arrivalWalk: 'founders-court',
    arrivalLabel: 'Walk from the Del Rey outdoor landing',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/resources/areaoffices/',
  },
  'way/420829694': {
    name: 'Desmond Hall',
    summary: 'North of Sunken Garden. The residential wings and central lounge have separate roof elevations.',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/residencehalls/desmond/',
  },
  'way/420829716': {
    name: 'Rosecrans Hall',
    summary: 'Beside Rosecrans Lane. Pale horizontal facade bands frame the darker central lounge.',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/residencehalls/rosecrans/',
  },
  'way/420829721': {
    name: 'Whelan Hall',
    summary: 'A three-story residence beside North Quad. The courtyard entrance sits under the brick lounge tower.',
    campusRoute: { from: 'founders-forecourt', to: 'whelan-main-doors', label: 'Walk to the courtyard entrance', view: { view: '3d' } },
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/residencehalls/whelan/',
  },
  'way/420830506': {
    name: 'Del Rey North',
    summary: 'Four-story residence with a taller entrance core. An exterior stair rises from Whelan Lane to the courtyard between the two Del Rey halls.',
    arrivalWalk: 'del-rey-lot-h',
    arrivalLabel: 'Walk from Lot H to the outdoor courtyard landing',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/residencehalls/delreynorth/',
  },
  'way/420830996': {
    name: 'Del Rey South',
    summary: 'Four-story residence facing Del Rey North across the outdoor court.',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/residencehalls/delreysouth/',
  },
  'way/420829695': {
    aliases: ['Doheny', 'Palm Quad', 'East Quad'],
    summary: 'Three-story residence at the east end of the courtyard, with an upper open belvedere.',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/residencehalls/doheny/',
    campusRoute: { from: 'east-aisle-north', to: 'palm-court', label: 'Show the route from the engineering quad', view: { view: '3d' } },
    arrivalWalk: 'palm-quad',
    arrivalLabel: 'Walk from Ignatian Circle into Palm Quad',
  },
  'way/420829713': {
    name: 'Palm North',
    summary: 'Four-story residence with three wings overlooking the lawn and the central court.',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/residencehalls/palmnorth/',
  },
  'way/1377073412': {
    name: 'Palm South',
    aliases: ['Palm Apartments'],
    summary: 'Four-story apartment residence along the south side of Palm Walk.',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/apartments/palmsouth/',
  },
  'way/420830995': {
    name: 'Hannon Apartments',
    aliases: ['Hannon Field', 'South residences', 'Lot A'],
    summary: 'Three-story residences on the west side of Hannon Field. The walk approaches along the outdoor path by Lot A.',
    campusRoute: { from: 'alumni-flags', to: 'hannon-apts', label: 'Show the Hannon Field route', view: { view: '3d' } },
    arrivalWalk: 'south',
    arrivalLabel: 'Walk from Alumni Mall to Hannon Apartments',
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/apartments/hannon/',
  },
  'way/420830502': {
    summary: 'Four-story residence at Hughes Terrace. The ground-floor frontage includes Iggy’s Café.',
    aliases: ['McKay', 'Iggy’s Café', 'Hughes Terrace'],
    campusRoute: { from: 'alumni-flags', to: 'mckay-hughes', label: 'Show the outdoor route to Hughes Terrace', view: { view: '3d' } },
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/suites/mckay/',
  },
  'way/420829719': {
    name: 'Tenderich Apartments',
    summary: 'Three-story residence beside Tenderich Basketball Court and west of the Hannon Apartments.',
    aliases: ['Tenderich Hall'],
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/apartments/tenderich/',
  },
  'way/420830113': {
    name: 'The Loft',
    summary: 'A lounge beside Hannon Apartments and the outdoor basketball court.',
    aliases: ['The Loft Sports Lounge'],
    officialUrl: 'https://studentaffairs.lmu.edu/housing/studenthousing/aboutlmustudenthousing/livingoptions/apartments/hannon/',
  },
  'way/420829697': {
    summary: 'LMU lists Computer Science and engineering classrooms and offices here.',
    officialUrl: 'https://cal.lmu.edu/doolan_hall',
    walkLabel: 'Preview walk from Doolan',
    mapUrl: 'https://map.concept3d.com/?id=777#!m/512305',
  },
  'way/420830480': {
    name: 'Pereira Hall',
    summary: 'A covered walk links Ignatian Circle to Pereira Quad. Use the north courtyard doors or the east approach beside the engineering aisle.',
    officialUrl: 'https://cal.lmu.edu/pereira_hall',
    mapUrl: 'https://map.concept3d.com/?id=777#!m/512330',
  },
  'way/703233794': {
    name: 'Life Sciences Building',
    summary: 'LMU lists this as Life Sciences Building. Earlier maps and the university tour use the former name.',
    aliases: ['LSB'],
    officialUrl: 'https://cal.lmu.edu/life-sciences-building',
  },
  'way/420831080': {
    name: 'Cheryl and Robert Gross Engineering Design Center',
    summary: 'The LMU Engineering Design Center provides fabrication and collaborative working space.',
    aliases: ['EDC'],
    officialUrl: 'https://cse.lmu.edu/graduateprograms/msme/research/cherylandrobertgrossengineeringdesigncenter/',
    mapUrl: 'https://map.concept3d.com/?id=777#!m/512308',
  },
  'way/420829708': {
    summary: 'East Hall sits behind Doolan Hall. The north main entrance faces the Engineering Design Center courtyard, beside the container workshop.',
    officialUrl: 'https://cal.lmu.edu/east_hall',
    arrivalWalk: 'doolan-east',
    arrivalLabel: 'View the north entrance at eye level',
    arrivalShot: 'EH-NORTH-MAIN',
    mapUrl: 'https://map.concept3d.com/?id=777#!m/512307',
  },
};

export function officialPlace(featureId) {
  return PLACE_DETAILS[featureId];
}

export function placeName(feature) {
  return officialPlace(feature.id)?.name ?? feature.name;
}

function normalize(text) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export const placeCategories = {
  academic: 'Buildings & libraries',
  arts: 'Arts & performance',
  athletics: 'Athletics',
  dining: 'Dining',
  ministry: 'Mission & ministry',
  parking: 'Parking & transportation',
  residence: 'Student housing',
  outdoors: 'Outdoor spaces & landmarks',
  services: 'Campus services',
};

const buildingEndpoints = {
  'way/420831421': 'xavier-arch-doors',
  'way/420830503': 'chapel-front-doors',
  'way/420830318': 'jesuit-commons-entry',
  'way/420829717': 'st-roberts-east-doors',
  'way/420829714': 'malone',
  'way/420830500': 'founders-west-doors',
  'way/364867684': 'university-bridge',
  'way/420670217': 'hannon',
  'way/420670216': 'rains-hall-entrance',
  'way/420830481': 'seaver-mall',
  'way/420829720': 'von-der-ahe-steps',
  'relation/6255315': 'fine-arts-east',
  'way/703233794': 'life-sciences',
  'way/420830480': 'pereira-court-doors',
  'way/420829697': 'east-aisle-north',
  'way/420829708': 'east-hall-north-entrance',
  'way/420831080': 'east-aisle-north',
  'way/420831181': 'daum-outdoor',
  'way/420829695': 'palm-court',
  'way/420830502': 'mckay-hughes',
  'way/420830995': 'hannon-apts',
  'way/420830462': 'communication-arts-outdoor',
  'lmu/pereira-annex': 'pereira-annex-garden-approach',
  'way/420830132': 'foley-annex-outdoor',
  'way/1377085429': 'burns-rec',
};

export function buildingEndpoint(id, transport) {
  const preferred = transport?.exterior_access_points?.find(({ building_id, primary }) => id === building_id && primary);
  return preferred?.endpoint ?? buildingEndpoints[id] ?? officialPlace(id)?.campusRoute?.to;
}

function buildingCategory(feature) {
  const official = officialPlace(feature.id);
  const name = placeName(feature);
  if (['way/420670736', 'way/420830640'].includes(feature.id)) return 'residence';
  if (/housing\/|residencehalls/.test(official?.officialUrl ?? '') || /apartments|^del rey|^palm (north|south)/i.test(name)) return 'residence';
  if (/gym|stadium|recreation|gersten|athletic|cage/i.test(name)) return 'athletics';
  if (/chapel|jesuitcommunity\//i.test(name + ' ' + (official?.officialUrl ?? ''))) return 'ministry';
  if (/theat(?:re|er)|fine arts|recital hall|art gallery|foley building/i.test(name)) return 'arts';
  if (/mbongi|bird nest/i.test(name)) return 'outdoors';
  if (/gate/i.test(name)) return 'parking';
  if (/facilities|student center|garage|public safety|university hall|central plant|children/i.test(name)) return 'services';
  return 'academic';
}

const landEndpoints = {
  'way/265895188': 'page-stadium',
  'way/265895189': 'smith-field',
  'way/299214311': 'sullivan-field',
  'way/1377087181': 'lot-g-north',
  'way/299214313': 'foley-pond-walk',
  'way/1377093701': 'hannon-lawton',
};

const fieldCards = {
  'way/1078085706': { name: 'Tenderich Basketball Court', aliases: ['Outdoor Hannon basketball court'],
    mapLabel: true, officialUrl: 'https://admin.lmu.edu/ue/events/exploreplan/rsoeventschedulingfaq/',
    summary: 'Outdoor basketball court between Tenderich Apartments and Hannon Loft.', sourceId: 'HA-TEN' },
  'way/299220257': { officialUrl: 'https://map.concept3d.com/?id=777#!m/597011',
    summary: 'Open recreation lawn east of the Hannon Apartments and north of Lot A.', sourceId: 'SHO-FIELD' },
  'way/265895188': { officialUrl: 'https://map.concept3d.com/?id=777#!m/222240',
    summary: 'George C. Page Stadium has its main exterior entrance at Pride Park.', sourceId: 'PS-PARK' },
  'way/265895189': { officialUrl: 'https://map.concept3d.com/?id=777#!m/222241',
    summary: 'Softball field with concrete terraces and a blue outfield wall.', sourceId: 'SF-WALL' },
  'way/299214311': { officialUrl: 'https://map.concept3d.com/?id=777#!m/222243',
    summary: 'Natural-grass soccer field beside the Lions Athletic Center.', sourceId: 'SU-GALLERY' },
};

export function campusPlaces(data, sites, transport) {
  const surfaces = data.land_surfaces ?? [];
  const foot = (feature) => feature ? [[feature.footprint_xz_m, ...(feature.inner_rings_xz_m ?? [])]] : undefined;
  const authored = new Map((sites?.mobility_areas ?? []).map((area) => [area.id, area]));
  const grouped = new Set();
  const placeRings = (...ids) => ids.flatMap((id) => {
    const area = authored.get(id);
    if (!area) return [];
    grouped.add(id);
    return [[area.ring_xz_m]];
  });
  const close = (ring) => [...ring, ring[0]];
  const center = (ring) => {
    const points = ring.slice(0, -1);
    return [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
  };
  const registeredIds = new Set([sites?.lincoln_entry?.fountain?.feature_id]);
  const fallbackNames = {
    'way/299220262': 'Burns Recreation Center Pool',
    'way/299220258': 'Gersten Lot',
    'way/816955065': 'University Hall short-stay parking · south bays',
    'way/816955066': 'University Hall short-stay parking · north bays',
    ...Object.fromEntries((sites?.athletics?.court_ids ?? []).map((id,i)=>[id,`LMU Tennis Center · court ${i+1}`])),
  };
  const unnamed = {
    parking: 'Mapped parking area', sport: 'Mapped sports court', grass: 'Mapped lawn',
    water: 'Water feature', pedestrian_area: 'Paved walking area', drivable_area: 'Paved vehicle area',
  };
  const land = surfaces.filter((feature)=>!registeredIds.has(feature.id) && (feature.name || unnamed[feature.surface])).map((feature) => {
    const xz = center(feature.footprint_xz_m);
    const {id,surface}=feature;
    const category=surface==='parking' ? 'parking' : surface==='sport'||id==='way/299220262' ? 'athletics' : 'outdoors';
    const parking = transport?.parking_facilities?.[id];
    const name = parking?.name ?? (feature.name || fallbackNames[id] || unnamed[surface]);
    const drollinger = sites?.athletics?.fields?.drollinger;
    const isDrollinger = id === drollinger?.id;
    const summary = surface==='parking' ? 'Check posted signs and the LMU map for current parking access and permits.'
      : isDrollinger ? 'The soccer field sits above the Drollinger Parking Plaza.' : undefined;
    const pool = id === sites?.athletics?.pool?.id ? sites.athletics.pool : undefined;
    const lot = id === sites?.athletics?.gersten_lot?.feature_id ? sites.athletics.gersten_lot : undefined;
    const hannonLot = id === sites?.loyola_corridor?.parking?.id;
    return {
      id, name: hannonLot ? 'Lot A · Hannon Parking Lot' : name, xz, category, footprints: foot(feature), osmId: id,
      summary: hannonLot ? 'Parking south of Hannon Field, with an outdoor sidewalk on Loyola Boulevard.'
        : pool ? 'The Burns competition pool reopened in September 2026. A public sidewalk runs along the north fence.' : summary,
      aliases: pool ? ['Burns Aquatics Center', 'Burns pool', 'University Pool']
        : feature.name && feature.name !== name ? [feature.name] : undefined,
      driveEndpoint: transport?.area_endpoints?.[id],
      routeStatus: parking?.access_review,

      mapLabel: Boolean(feature.name || pool || lot),
      endpoint: hannonLot ? sites.loyola_corridor.parking.walk_endpoint?.id
        : isDrollinger ? drollinger.garage?.field_access?.field_endpoint.id : pool?.walk_endpoint?.id ?? landEndpoints[id],
      officialUrl: hannonLot ? 'https://admin.lmu.edu/parking/affiliatevisitorparking/' : pool?.source_url
        ?? transport?.sources?.[parking?.source_id] ?? (lot && 'https://map.concept3d.com/?id=777#!m/992069'),
      sourceId: isDrollinger ? drollinger.source_ids[0] : pool ? 'BR-2026-OPEN' : lot?.source_ids[0],
      arrival: pool ? { walk: 'athletics', shot: 'BR-POOL-OUTSIDE', label: 'View the pool from the public sidewalk' } : undefined,
      surfaceElevation: isDrollinger ? drollinger.deck_elevation_m : pool?.water_elevation_m,
      surfaceLift: pool ? .11 : isDrollinger ? .172 : .33,
      ...fieldCards[id],
    };
  });
  if (transport?.parking_structures) {
    const landIds = new Set(land.map(({ id }) => id));
    for (const [id, facility] of Object.entries(transport.parking_structures)) {
      const mappedArea = Object.keys(facility.surface_roles).find((areaId) => landIds.has(areaId));
      if (mappedArea) {
        const place = land.find(({ id }) => id === mappedArea);
        place.summary = facility.policy_summary;
        continue;
      }
      const endpoint = data.route_endpoints.drive.find(({ id }) => id === facility.drive_endpoint);
      const node = endpoint?.end_node ?? endpoint?.node;
      const way = data.highways.find(({ osm_node_ids }) => osm_node_ids.includes(node));
      if (!way) continue;
      land.push({
        id: `parking-facility/${id}`, name: facility.name, category: 'parking',
        xz: way.centerline_xz_m[way.osm_node_ids.indexOf(node)], mapLabel: false,
        driveEndpoint: facility.drive_endpoint, summary: facility.policy_summary,
        officialUrl: transport.sources[facility.source_ids[0]],
      });
    }
  }
  const mckayQuad = sites?.south_housing?.mckay_quad;
  if (mckayQuad) land.push({
    id: 'lmu/place/mckay-quad', name: 'McKay Quad', aliases: ['Iggy’s Café patio'],
    xz: mckayQuad.site_xz_m, category: 'outdoors', footprints: [[mckayQuad.footprint_xz_m]],
    endpoint: mckayQuad.endpoint.id, sourceId: 'MK-LMU',
    officialUrl: 'https://cal.lmu.edu/mckay_quad',
    summary: 'Outdoor courtyard and Iggy’s Café patio at McKay Hall. The path branches off the Ignatian Circle sidewalk.',
  });
  const gerstenCourt = sites?.athletics?.covered_court;
  if (gerstenCourt) land.push({
    id: 'lmu/place/gersten-covered-court', name: 'Gersten covered north entrance',
    aliases: ['Burns–Gersten covered court', 'Gersten north doors'], xz: [-111,171.2], category: 'athletics',
    footprints: [[gerstenCourt.apron_xz_m]], endpoint: gerstenCourt.walk.endpoint.id, sourceId: 'GE-ABC-P',
    summary: 'Covered outdoor approach between Burns Recreation Center and the north doors of Gersten Pavilion.',
    officialUrl: 'https://cal.lmu.edu/gersten_pavilion',
    arrival: { walk: 'athletics', shot: 'GE-COURT-DOORS', label: 'Preview the covered entrance' },
  });
  const pridePark = sites?.athletics?.stadium_approach?.pride_apron_xz_m;
  if (pridePark) land.push({
    id: 'lmu/place/pride-park', name: 'Pride Park', aliases: ['Page Stadium entrance', 'Page Stadium plaza'],
    category: 'outdoors', xz: center(pridePark), endpoint: 'page-stadium', sourceId: 'PS-PARK',
    officialUrl: 'https://lmulions.com/sports/2018/5/29/school-bio-page-html.aspx',
    summary: 'Outdoor entrance plaza at Page Stadium, reached by the path from Gersten.',
    footprints: [[pridePark]],
  });
  if (sites?.engineering_quad) land.push({
    id: 'lmu/place/pereira-quad', name: 'Pereira Quad', aliases: ['Engineering Quad'],
    category: 'outdoors', xz: [-22.8, 18.5], sourceId: 'EQ-LMU', officialUrl: 'https://cal.lmu.edu/pereira_quad',
    summary: 'An outdoor quad between Pereira and Doolan Halls.',
    footprints: [[close([[-37,-3.0],[-8,-3.0],[-8.0,45.0],[-35.3,44.4]])]],
  });
  const coffee = sites?.central?.coffee_cart;
  if (coffee) land.push({
    id: 'lmu/place/foley-coffee-cart', name: 'Lion Boba and Coffee Cart @ Foley',
    officialUrl: 'https://map.concept3d.com/?id=777#!m/511179',
    aliases: ['Foley Coffee Cart', 'Coffee Kiosk'], category: 'dining', xz: coffee.center_xz_m,
    endpoint: 'foley-pond-walk', sourceId: 'CF-W1',
    summary: 'The walk-up coffee and boba cart is beside Foley Fountain, between Foley Building and Seaver Science Hall.',
  });
  const jesuit = sites?.jesuit_community;
  if (jesuit) land.push({
    id: 'lmu/place/arrupe-house', name: 'Arrupe House', aliases: ['Jesuit Community'],
    category: 'ministry', xz: jesuit.arrupe_xz_m, sourceId: 'JC-MAP',
    summary: 'The bluff-side wing adjoining Xavier Hall in the Jesuit Community.',
  });
  if (sites?.east_parking) land.push({
    id: 'lmu/place/lot-f', name: 'Lot F · Engineering and East Hall', aliases: ['Parking Lot F'],
    category: 'parking', xz: [57.1, 22], endpoint: 'lot-f', driveEndpoint: transport?.area_endpoints['lot-f-parking'],
    summary: 'Faculty and staff parking with a shared outdoor approach. The signed south wall closes the through aisle.',
    sourceId: 'AF-LOT-F-S',
    footprints: placeRings('lot-f-parking','lot-f-shared-aisle'),
  });
  const lotW = sites?.north_quad?.whelan_lot;
  if (lotW?.access_stalls_xz_m?.length && transport?.parking_facilities?.['lot-w-accessible-bays']) {
    land.push({
      id: 'parking-facility/lot-w-accessible-bays', name: 'Lot W · accessible bays', category: 'parking',
      aliases: ['Whelan Hall parking', 'Lot W'],
      xz: center(close(lotW.access_stalls_xz_m[0])),
      footprints: lotW.access_stalls_xz_m.map((ring) => [close(ring)]),
      endpoint: lotW.endpoints[1].id, driveEndpoint: transport.parking_facilities['lot-w-accessible-bays'].drive_endpoint,
      sourceId: 'RP-N4', officialUrl: transport.sources['LMU-PARKING-MAPS'],
      summary: 'Two marked accessible bays beside the chapel-side access lane. Follow the posted parking restrictions.',
    });
  }
  if (sites?.lincoln_entry) land.push({
    id: 'lmu/place/lincoln-fountain', name: 'Lincoln Boulevard entrance & fountain', aliases: ['Main entrance', 'Lincoln Fountain'],
    category: 'parking', xz: sites.lincoln_entry.fountain.center_xz_m, endpoint: 'lincoln-fountain',
    sourceId: sites.entry_signs?.lincoln_south ? 'LI-BUILT-S' : 'LI-KERB',
    officialUrl: 'https://admin.lmu.edu/greenlmu/initiatives/waterconservation/lincolnfountain/',
    summary: 'Main visitor entrance on LMU Drive, framed by ribbed walls. The south monument curves around the fountain rock bed.',
    arrival: sites.entry_signs?.lincoln_south ? { walk: 'lincoln', shot: 'LI-BUILT-S-3D', label: 'View the fountain and entrance lettering' } : undefined,
    footprints: foot(surfaces.find(({id})=>id===sites.lincoln_entry.fountain.feature_id)),
  });
  const forecourt = sites?.university_arrival?.forecourt_walk;
  if (forecourt) land.push({
    id: 'lmu/place/university-flagpoles', name: 'University Hall Flagpoles',
    aliases: ['University Hall ground entrance', 'Flagpole shuttle stop'], category: 'outdoors',
    xz: [-762.3, 192.8], endpoint: 'university-front', sourceId: 'UH-EDU',
    officialUrl: 'https://cal.lmu.edu/university_hall_flagpoles',
    summary: 'The flagpoles sit outside the LMU Drive entrance. The marked walk ends outside the main doors.',
  });
  const bridgeWays = (data.highways ?? []).filter(({ id }) =>
    ['way/354907429', 'way/354907430'].includes(id) && data.elevated_ways?.[id]);
  const bridgeSpan = bridgeWays.find(({ id }) => id === 'way/354907430');
  if (bridgeSpan) {
    const footprints = bridgeWays.map(({ id, centerline_xz_m: original }) => {
      const profile = sites?.levecke?.profiles?.[id] ?? data.elevated_ways[id];
      const points = profile.model_centerline_xz_m ?? original;
      const [x, z] = points[0];
      const [u, v] = points.at(-1);
      const offset = profile.width_m / (2 * Math.hypot(u - x, v - z));
      const dx = (v - z) * offset;
      const dz = (x - u) * offset;
      return [close([[x + dx, z + dz], [u + dx, v + dz], [u - dx, v - dz], [x - dx, z - dz]])];
    });
    land.push({
      id: bridgeSpan.id, name: 'LeVecke Bridge', aliases: ['University Hall footbridge'],
      category: 'outdoors', xz: sites?.levecke?.profiles?.[bridgeSpan.id]?.model_centerline_xz_m[1] ?? bridgeSpan.centerline_xz_m[1], endpoint: 'university-bridge',
      summary: 'The pedestrian deck links the Leavey residences and University Hall’s fourth-floor doors above LMU Drive.',
      footprints, footprintWays: bridgeWays.map(({ id }) => id), surfaceLift: .055,
      osmId: bridgeSpan.id, sourceId: sites?.levecke ? 'LC-BRIDGE' : 'SV-14',
    });
  }
  const fan = sites?.central?.regents_fan;
  if (fan) land.push({
    id: 'lmu/place/regents-terrace', name: 'Regents Terrace', aliases: ['Regents Terrance', 'Fan Steps'],
    category: 'outdoors', xz: [fan.center_xz_m[0], fan.center_xz_m[1] - fan.inner_radii_m[1]],
    endpoint: 'regents-terrace', sourceId: fan.source_ids[0],
    summary: 'Fan-shaped stairs connect the Sunken Garden side to the Alumni Mall terraces.',
    footprints: placeRings('regents-lower-terrace','regents-upper-terrace'),
  });
  const tennis = sites?.athletics?.tennis;
  if (tennis) {
    const [x0,z0,x1,z1] = tennis.bounds_xz_m;
    land.push({
      id: tennis.id, name: tennis.name, aliases: ['Burns Tennis Center', 'Tennis Center'],
      category: 'athletics', xz: [(x0+x1)/2,(z0+z1)/2],
      sourceId: tennis.source_ids[0], officialUrl: tennis.official_url,
      endpoint: tennis.walk_endpoint.id,
      arrival: { walk:'athletics',shot:'TN-OUTSIDE',label:'View from the southwest walkway' },
      mapUrl: 'https://map.concept3d.com/?id=777#!m/222242',
      summary: 'Six outdoor hard courts south of Burns Aquatics, with a shared exterior path along the south fence.',
    });
  }
  const sand = sites?.athletics?.fields?.sand_volleyball;
  if (sand) land.push({
    id: 'lmu/place/burns-sand', name: 'Burns Beach Volleyball Courts', aliases: ['Sand volleyball'],
    category: 'athletics', xz: sand.courts[0].center_xz_m, endpoint: 'burns-rec', sourceId: sand.source_ids[0],
    officialUrl: 'https://map.concept3d.com/?id=777#!m/992068',
    summary: 'Four sand courts near Burns Recreation Center and the Loyola Boulevard roundabout.',
    footprints: sand.sand_areas_xz_m.map((ring) => [close(ring)]),
  });
  if (sites?.bluff?.tongva) land.push({
    id: 'lmu/place/tongva-memorial', name: 'Tongva Memorial', category: 'outdoors',
    xz: sites.bluff.tongva.center_xz_m, endpoint: 'tongva-bluff',
    summary: 'A circular memorial plaza on the Bluff near O’Malley, with low curved stone seats and a radial pavement inset.',
    sourceId: 'LC-TONGVA', footprints:placeRings('tongva-memorial-court'),
  });
  const sculptureGarden = sites?.bluff?.sculpture_garden;
  if (sculptureGarden) land.push({
    id: sculptureGarden.id, name: 'Sculpture Garden', category: 'outdoors', xz: sculptureGarden.center_xz_m,
    endpoint: 'chapel-bluff', sourceId: sculptureGarden.source_ids[0], footprints: [[close(sculptureGarden.lawn_xz_m)]],
    summary: 'A lawn and shaded paths west of Sacred Heart Chapel, with the Fiat statue and benches beside the bluff.',
    officialUrl: 'https://cal.lmu.edu/sculpture_garden',
    arrival: { walk:'bluff',shot:'SG-BENCH-WALK',label:'Preview the bluff-side garden seats' },
  });
  for (const { id, name, center_xz_m: xz, footprint_xz_m: ring, link, source_ids,
    description, aliases, surface_lift_m: surfaceLift, surface_elevation_m: surfaceElevation, arrival, endpoint, paving_rings_xz_m: paving } of Object.values(sites?.public_art ?? {})) {
    land.push({
      id, name, aliases, xz, footprints: paving ? [paving.map(close)] : ring ? [[close(ring)]] : [], surfaceLift, surfaceElevation,
      category: 'outdoors', summary: description, sourceId: source_ids[0],
      officialUrl: link, arrival, endpoint,
    });
  }
  const lionsDen=sites?.central?.buildings?.['way/420829714']?.north_court;
  if(lionsDen) land.push({
    id:lionsDen.id, name:lionsDen.name, xz:lionsDen.center_xz_m,category:'dining',
    aliases:['Lion’s Den Coffee Shop','Malone north patio'],endpoint:lionsDen.endpoint.id,
    footprints:[[lionsDen.footprint_xz_m]],surfaceLift:.26,sourceId:'T-05',
    summary:'Outdoor paver courtyard at the student-run coffee shop on the north side of Malone Student Center.',
    officialUrl:'https://cal.lmu.edu/lions_den_coffee_shop',
    arrival:{walk:'lions-den',shot:'ML-DEN-COURT',label:'Walk to the Lion’s Den courtyard'},
  });
  const lair = sites?.central?.buildings?.['way/420829714']?.lair_patio;
  if (lair) land.push({
    id: lair.id, name: 'The Lair · dining patio', xz: lair.center_xz_m, category: 'dining',
    aliases: ['The Lair Marketplace', 'Malone dining patio', 'Lair terrace'],
    endpoint: lair.public_approach.endpoint.id, footprints: [[lair.footprint_xz_m]], surfaceLift: lair.pavement_lift_m + .035,
    sourceId: lair.source_ids[0], officialUrl: 'https://cal.lmu.edu/lair',
    summary: 'The 2026 outdoor dining terrace has gray umbrellas, blue-gray seating and raised tree planters. The main entrance is inside Malone. The nearby Palm Walk approach remains open.',
    arrival: { walk: 'palm-east', shot: 'LR-PALM-WALK', label: 'Preview from Palm Walk' },
  });
  const artsCourt = sites?.academic_core?.dunning?.sunken_court;
  if (artsCourt) land.push(
    { id:artsCourt.id, name:'Dunning Courtyard', xz:[-269.54,51.29], category:'outdoors',
      aliases:['George A. V. Dunning Courtyard','Burns Fine Arts courtyard'], sourceId:'BA-DUNNING-N',
      summary:'Open teaching and gathering court between Hogan Hall, the art studios and Laband Art Gallery.',
      officialUrl:'https://cal.lmu.edu/dunning_courtyard',
      arrival:{walk:'academic-core',shot:'BA-DUNNING-STUDIOS',label:'View inside Dunning Courtyard'} },
    { id:'lmu/place/laband-art-gallery', name:'Laband Art Gallery', xz:[-270.05,57.88], category:'arts',
      aliases:['Laband Gallery','Walter and Francine Laband Art Gallery'], sourceId:'BA-LABAND',
      summary:'University art gallery with a teal-framed entrance under the vine trellis in Dunning Courtyard.',
      officialUrl:'https://cfa.lmu.edu/labandgallery/visit/',
      arrival:{walk:'academic-core',shot:'AC-DUNNING',label:'View the gallery entrance'} },
  );
  const arc = sites?.academic_core?.arc_of_time;
  if (arc) land.push({
    id:arc.id, name:arc.name, xz:arc.center_xz_m, category:'outdoors',
    aliases:['Seaver east garden walk','Deep Time'], endpoint:arc.end.id,
    footprints:[[arc.footprint_xz_m]], surfaceLift:.134, sourceId:arc.source_ids[0],
    summary:'Curved outdoor walk with garden pockets interpreting deep time between Seaver Science Hall and Life Sciences.',
    officialUrl:arc.source_url, arrival:{walk:'arc-of-time',shot:'AT-MODEL-CENTER',label:'Walk the Arc of Time'},
  });
  const court = sites?.academic_core?.hannon_court;
  if (court) land.push({
    id:court.id, name:court.name, xz:court.center_xz_m, category:'outdoors',
    aliases:['Hannon Courtyard','Life Sciences entry court'], endpoint:court.endpoint.id,
    footprints:[[court.footprint_xz_m]], surfaceLift:.094, sourceId:court.source_ids[0],
    summary:'Stepped courtyard between the Life Sciences Building wings, reached from the Arc of Time path beside Seaver Science Hall.',
    officialUrl:court.source_url, arrival:{walk:'hannon-court',shot:'LSB-COURT-ENTRY',label:'Walk to the courtyard entrance'},
  });
  if (sites?.native_meadows) {
    const {twin_oaks:twin,rax} = sites.native_meadows;
    for (const item of [
      { place:twin, endpoint:twin.walk.id, source:'TO-CURES', walk:'twin-oaks', shot:'TO-GARDEN',
        aliases:['Twin Oaks', 'Del Rey Theatre garden'], summary:'Native planting under two coast live oaks behind Doheny and Palm South.',
        link:'https://curesblog.lmu.edu/twin-oaks-pollinator-garden-attracts-monarch-butterflies/' },
      { place:rax, endpoint:rax.west_walk.id, source:'RAX-LIVE', walk:'rax-meadow', shot:'RAX-COURT',
        aliases:['Research Annex Meadow', 'Hummingbird Alley'], summary:'Native meadow with a campus bird-feeding station near the Research Annex.',
        link:'https://academics.lmu.edu/cures/research/human-animalcoexistence/' },
    ]) land.push({
      id:item.place.id,name:item.place.name,xz:item.place.center_xz_m,aliases:item.aliases,category:'outdoors',
      footprints:[[item.place.footprint_xz_m]],surfaceLift:.13,summary:item.summary,sourceId:item.source,
      endpoint:item.endpoint,officialUrl:item.link,arrival:{walk:item.walk,shot:item.shot,label:'View the garden path'},
    });
  }
  if (sites?.east_annex_aisle) {
    land.push({
      id:'lmu/place/east-annex-aisle', name:'East Annexes · shared parking aisle',
      aliases:['North Hall parking','Research Annex parking','South Hall parking'], category:'parking',
      xz:[61,-101.1], endpoint:'east-annex-aisle',
      sourceId:'EA-C3', footprints:placeRings('east-annex-aisle'), surfaceLift:0.205,
      summary:'The shared campus aisle passes Daum Annex, North Hall, Research Annex and South Hall, then continues to Lot F.',
      arrival:{walk:'east-annex-aisle',shot:'EA-C4-3D-2',label:'Walk the east aisle'},
    });
  }
  if (sites?.shea_terrace?.surface_zones) {
    const hall = data.buildings.find(({id}) => id === sites.shea_terrace.building_id);
    if (hall) {
      land.push(sheaPlace(hall.footprint_xz_m, sites.shea_terrace));
      grouped.add('shea-lower-gallery');
      grouped.add('shea-fountain-passage');
    }
  }
  for (const area of authored.values()) {
    if (grouped.has(area.id)) continue;
    land.push({
      id: `lmu/area/${area.id}`, name: area.name, category: 'outdoors', mapLabel: false,
      xz: center(area.ring_xz_m), footprints: [[area.ring_xz_m]],
      surfaceElevation: area.surface_elevation_m,
      surfaceLift: Number.isFinite(area.surface_elevation_m) ? .08 : .31,
      summary: area.detail, sourceId: area.source_ids?.[0],
    });
  }
  return land;
}

export function makePlaceIndex(buildings, landmarks = []) {
  const entries = Array.from(buildings)
    .filter(({ feature }) => placeName(feature)?.trim())
    .map(({ feature }) => {
      const name = normalize(placeName(feature));
      const aliases = officialPlace(feature.id)?.aliases ?? [];
      return {
        id: feature.id,
        name,
        searchable: [name, normalize(feature.name ?? ''), normalize(feature.id), ...aliases.map(normalize)],
        pilot: feature.target,
        category: buildingCategory(feature),
      };
    });
  return entries.concat(landmarks.map(({ id, name, aliases = [], category }) => ({
    id, name: normalize(name), searchable: [name, id, ...aliases].map(normalize), category,
  })));
}

export function searchPlaces(index, query, category = '', full = false) {
  const normalized = normalize(query);
  const candidates = category ? index.filter((place) => place.category === category) : index;
  if (!normalized) {
    if (query.trim()) return [];
    return candidates.filter(({ pilot }) => full || pilot)
      .toSorted((a, b) => Number(Boolean(b.pilot)) - Number(Boolean(a.pilot)) || a.name.localeCompare(b.name))
      .map(({ id }) => id);
  }
  const tokens = normalized.split(' ');
  return candidates
    .filter(({ searchable }) => searchable.some((text) => {
      const words = text.split(' ');
      return tokens.every((token) => words.some((word) => word.startsWith(token)));
    }))
    .sort((a, b) => matchRank(a, normalized) - matchRank(b, normalized)
      || Number(Boolean(b.pilot)) - Number(Boolean(a.pilot)) || a.name.localeCompare(b.name))
    .map(({ id }) => id);
}

function matchRank(place, query) {
  if (place.name === query) return 0;
  if (place.searchable.includes(query)) return 1;
  return place.name.startsWith(query) ? 2 : 3;
}
