/**
 * Wissensbasis für Zutaten: Synonyme, Verknüpfung zur Preisbasis, Basis-Vorrat,
 * Stückgewichte und Sonder-Einheiten. Alle Aliase kleingeschrieben.
 *
 * Mengen in `pieceAmount` und `unitAmounts` sind in der Basiseinheit des verknüpften
 * Produkts angegeben (g, ml oder stk). Werte sind übliche Küchen-Richtwerte.
 */

export type IngredientCategory =
  | "gemuese" | "obst" | "kraeuter" | "fleisch" | "fisch" | "milch" | "ei"
  | "getreide" | "huelsenfruechte" | "konserve" | "gewuerz" | "oel" | "sauce" | "backen" | "sonstiges";

export interface IngredientInfo {
  key: string;
  label: string;
  aliases: string[];
  category: IngredientCategory;
  productId?: string;
  /** Basis-Vorrat – wird nicht eingekauft */
  pantry?: boolean;
  /** Menge eines Stücks (ohne Einheit / „Stück“) in Produkt-Basiseinheit */
  pieceAmount?: number;
  /** Sonder-Einheiten → Menge in Produkt-Basiseinheit */
  unitAmounts?: Record<string, number>;
  /** Dichte für Löffel/Tassen → Gramm (Standard 1) */
  gramsPerMl?: number;
}

const k = (
  key: string,
  label: string,
  category: IngredientCategory,
  aliases: string[],
  extra: Omit<IngredientInfo, "key" | "label" | "category" | "aliases"> = {},
): IngredientInfo => ({ key, label, category, aliases: [key, ...aliases], ...extra });

const pantry = (key: string, label: string, category: IngredientCategory, aliases: string[] = []) =>
  k(key, label, category, aliases, { pantry: true });

export const INGREDIENTS: IngredientInfo[] = [
  // Gemüse & Obst
  k("paprika", "Paprika", "gemuese", ["paprikaschote", "paprikaschoten", "rote paprika", "gelbe paprika", "grüne paprika", "paprika-mix", "spitzpaprika", "bell pepper", "bell peppers"], { productId: "paprika", pieceAmount: 160 }),
  k("zucchini", "Zucchini", "gemuese", ["zucchinis", "zucchino", "courgette"], { productId: "zucchini", pieceAmount: 1, unitAmounts: { g: 1 / 250 } }),
  k("zwiebel", "Zwiebel", "gemuese", ["zwiebeln", "rote zwiebel", "rote zwiebeln", "gemüsezwiebel", "gemüsezwiebeln", "schalotte", "schalotten", "onion", "onions", "red onion"], { productId: "zwiebel", pieceAmount: 150 }),
  k("knoblauch", "Knoblauch", "gemuese", ["knoblauchzehe", "knoblauchzehen", "knofi", "garlic", "garlic clove", "garlic cloves"], { productId: "knoblauch", pieceAmount: 0.1, unitAmounts: { Zehe: 0.1, Knolle: 1, g: 1 / 50 } }),
  k("brokkoli", "Brokkoli", "gemuese", ["broccoli", "brokkoliröschen"], { productId: "brokkoli", pieceAmount: 1, unitAmounts: { g: 1 / 500, Kopf: 1 } }),
  k("karotte", "Karotte", "gemuese", ["karotten", "möhre", "möhren", "mohrrübe", "mohrrüben", "carrot", "carrots"], { productId: "karotten", pieceAmount: 80 }),
  k("kartoffel", "Kartoffel", "gemuese", ["kartoffeln", "festkochende kartoffeln", "mehligkochende kartoffeln", "drillinge", "potato", "potatoes"], { productId: "kartoffeln", pieceAmount: 150 }),
  k("kuerbis", "Kürbis", "gemuese", ["kürbis", "hokkaido", "hokkaidokürbis", "hokkaido-kürbis", "butternut", "butternutkürbis", "butternut-kürbis", "pumpkin"], { productId: "kuerbis", pieceAmount: 1, unitAmounts: { g: 1 / 1200 } }),
  k("zitrone", "Zitrone", "obst", ["zitronen", "bio-zitrone", "bio-zitronen", "biozitrone", "lemon", "lemons"], { productId: "zitronen", pieceAmount: 1 }),
  k("zitronensaft", "Zitronensaft", "obst", ["saft einer zitrone", "lemon juice"], { productId: "zitronen", pieceAmount: 1, unitAmounts: { ml: 1 / 40, g: 1 / 40, EL: 15 / 40, TL: 5 / 40 } }),
  k("cherrytomate", "Cherrytomaten", "gemuese", ["cherrytomaten", "cherry-tomaten", "kirschtomate", "kirschtomaten", "cocktailtomaten", "datteltomaten", "cherry tomatoes"], { productId: "tomaten", pieceAmount: 15 }),
  k("tomate", "Tomate", "gemuese", ["tomaten", "fleischtomate", "fleischtomaten", "rispentomaten", "tomato", "tomatoes"], { productId: "tomaten", pieceAmount: 100 }),
  k("spinat", "Spinat", "gemuese", ["babyspinat", "blattspinat", "spinach", "baby spinach"], { productId: "spinat", unitAmounts: { Handvoll: 30 } }),
  k("ingwer", "Ingwer", "gemuese", ["ingwerwurzel", "frischer ingwer", "ginger"], { productId: "ingwer", pieceAmount: 20 }),
  k("petersilie", "Petersilie", "kraeuter", ["glatte petersilie", "krause petersilie", "parsley"], { productId: "petersilie", pieceAmount: 1, unitAmounts: { Bund: 1, Zweig: 0.1, Handvoll: 0.5, g: 1 / 30, EL: 0.1, TL: 0.05 } }),
  k("eisbergsalat", "Eisbergsalat", "gemuese", ["eisberg", "kopfsalat", "iceberg lettuce"], { productId: "eisberg", pieceAmount: 1, unitAmounts: { Kopf: 1, g: 1 / 500 } }),
  k("fruehlingszwiebel", "Frühlingszwiebel", "gemuese", ["frühlingszwiebel", "frühlingszwiebeln", "lauchzwiebel", "lauchzwiebeln", "spring onion", "spring onions", "scallions"], { productId: "fruehlingszwiebeln", pieceAmount: 1 / 6, unitAmounts: { Bund: 1, Stange: 1 / 6, g: 1 / 120 } }),
  k("suesskartoffel", "Süßkartoffel", "gemuese", ["süßkartoffel", "süßkartoffeln", "süsskartoffel", "süsskartoffeln", "sweet potato", "sweet potatoes"], { productId: "suesskartoffel", pieceAmount: 300 }),
  k("apfel", "Apfel", "obst", ["äpfel", "apple", "apples"], { productId: "aepfel", pieceAmount: 150 }),

  // Brot
  k("tortilla", "Tortilla", "getreide", ["tortillas", "weizentortilla", "weizentortillas", "wraps", "wrap", "tortilla wraps"], { productId: "tortillas", pieceAmount: 1 }),
  k("toast", "Toast", "getreide", ["toastbrot", "sandwichtoast", "toastscheiben"], { productId: "toast", pieceAmount: 40, unitAmounts: { Scheibe: 40 } }),

  // Kühlregal
  k("feta", "Feta", "milch", ["schafskäse", "hirtenkäse", "feta-käse", "fetakäse", "feta cheese"], { productId: "feta", pieceAmount: 200 }),
  k("parmesan", "Parmesan", "milch", ["grana padano", "parmigiano", "parmigiano reggiano", "pecorino", "hartkäse", "parmesan cheese"], { productId: "parmesan", unitAmounts: { EL: 6, TL: 2 } }),
  k("butter", "Butter", "milch", ["süßrahmbutter", "butterflöckchen"], { productId: "butter", gramsPerMl: 0.95 }),
  k("sahne", "Sahne", "milch", ["schlagsahne", "kochsahne", "süße sahne", "cream", "heavy cream"], { productId: "sahne", unitAmounts: { Becher: 200 } }),
  k("ei", "Ei", "ei", ["eier", "egg", "eggs", "freilandeier"], { productId: "eier", pieceAmount: 1 }),
  k("quark", "Quark", "milch", ["speisequark", "magerquark", "kräuterquark", "sahnequark"], { productId: "quark", unitAmounts: { Becher: 250 } }),
  k("cheddar", "Cheddar", "milch", ["cheddarkäse", "cheddar-käse", "cheddar cheese"], { productId: "cheddar", unitAmounts: { Scheibe: 20 } }),
  k("gnocchi", "Gnocchi", "getreide", ["kartoffelgnocchi"], { productId: "gnocchi" }),
  k("mozzarella", "Mozzarella", "milch", ["büffelmozzarella"], { productId: "mozzarella", pieceAmount: 125 }),
  k("joghurt", "Joghurt", "milch", ["griechischer joghurt", "naturjoghurt", "yoghurt", "yogurt"], { productId: "joghurt", unitAmounts: { Becher: 150 } }),

  // Fleisch & Fisch
  k("haehnchenbrust", "Hähnchenbrust", "fleisch", ["hähnchenbrust", "hähnchenbrustfilet", "hähnchenbrustfilets", "hähnchenfilet", "hähnchenfilets", "hühnerbrust", "hühnerbrustfilet", "hähnchen", "chicken breast", "chicken breasts"], { productId: "haehnchen", pieceAmount: 150 }),
  k("hackfleisch", "Hackfleisch", "fleisch", ["hack", "rinderhack", "rinderhackfleisch", "gemischtes hackfleisch", "gemischtes hack", "ground beef", "minced beef"], { productId: "hack" }),
  k("lachs", "Lachs", "fisch", ["lachsfilet", "lachsfilets", "salmon", "salmon fillet"], { productId: "lachs", pieceAmount: 125 }),

  // Trockenware
  k("reis", "Reis", "getreide", ["basmatireis", "basmati", "langkornreis", "jasminreis", "rice", "basmati rice"], { productId: "basmati", gramsPerMl: 0.8 }),
  k("risottoreis", "Risottoreis", "getreide", ["arborio", "arborioreis", "carnaroli", "risotto-reis", "risotto reis"], { productId: "risotto", gramsPerMl: 0.8 }),
  k("spaghetti", "Spaghetti", "getreide", ["spaghettini", "linguine", "tagliatelle", "bandnudeln"], { productId: "spaghetti" }),
  k("penne", "Penne", "getreide", ["rigatoni", "fusilli", "farfalle", "nudeln", "pasta", "makkaroni", "maccheroni"], { productId: "penne" }),
  k("linsen", "Linsen", "huelsenfruechte", ["rote linsen", "gelbe linsen", "berglinsen", "lentils", "red lentils"], { productId: "linsen", gramsPerMl: 0.8 }),
  k("reispapier", "Reispapier", "getreide", ["reispapierblätter", "rice paper"], { productId: "reispapier", unitAmounts: { Blatt: 8 } }),

  // Konserven
  k("kidneybohnen", "Kidneybohnen", "huelsenfruechte", ["kidney-bohnen", "rote bohnen", "kidney beans"], { productId: "kidney" }),
  k("dosentomaten", "Gehackte Tomaten", "konserve", ["gehackte tomaten", "stückige tomaten", "pizzatomaten", "tomaten aus der dose", "geschälte tomaten", "dosentomaten", "canned tomatoes"], { productId: "tomaten-dose" }),
  k("kokosmilch", "Kokosmilch", "konserve", ["kokosnussmilch", "coconut milk"], { productId: "kokosmilch" }),
  k("mais", "Mais", "konserve", ["zuckermais", "corn", "sweetcorn"], { productId: "mais" }),
  k("kichererbsen", "Kichererbsen", "huelsenfruechte", ["chickpeas"], { productId: "kichererbsen" }),
  k("passata", "Passata", "konserve", ["passierte tomaten", "tomatenpüree", "tomato passata"], { productId: "passata" }),

  // Saucen
  k("teriyaki", "Teriyaki-Sauce", "sauce", ["teriyaki-sauce", "teriyakisauce", "teriyaki sauce"], { productId: "teriyaki" }),
  k("currypaste", "Currypaste", "sauce", ["rote currypaste", "grüne currypaste", "gelbe currypaste", "curry paste", "red curry paste"], { productId: "currypaste", gramsPerMl: 1 }),

  // Erweiterung: Fleisch & Fisch
  k("rinderhuefte", "Rinderhüftsteak", "fleisch", ["rinderhüftsteak", "rinderhüftsteaks", "hüftsteak", "hüftsteaks", "rumpsteak", "rumpsteaks", "rindersteak", "rindersteaks", "steak", "steaks", "beef steak"], { productId: "rinderhuefte", pieceAmount: 200 }),
  k("schweinefilet", "Schweinefilet", "fleisch", ["schweinelende", "schweinefilets", "pork tenderloin"], { productId: "schweinefilet", pieceAmount: 450 }),
  k("schnitzel", "Schweineschnitzel", "fleisch", ["schweineschnitzel", "schnitzelfleisch", "schnitzel vom schwein"], { productId: "schnitzel", pieceAmount: 150 }),
  k("haehnchenschenkel", "Hähnchenschenkel", "fleisch", ["hähnchenschenkel", "hähnchen-unterschenkel", "hähnchenunterschenkel", "unterschenkel", "hähnchenkeule", "hähnchenkeulen", "hähnchenoberkeulen", "chicken thighs"], { productId: "haehnchenschenkel", pieceAmount: 250 }),
  k("putenbrust", "Putenbrust", "fleisch", ["putenbrustfilet", "putenfilet", "putenschnitzel", "putenbrustfilets", "turkey breast"], { productId: "putenbrust", pieceAmount: 150 }),
  k("gulasch", "Rindergulasch", "fleisch", ["rindergulasch", "gulaschfleisch", "rindfleisch für gulasch", "schmorfleisch"], { productId: "gulasch" }),
  k("bratwurst", "Bratwurst", "fleisch", ["bratwürste", "rostbratwürste", "rostbratwürstchen", "grobe bratwurst"], { productId: "bratwurst", pieceAmount: 100 }),
  k("speck", "Speck", "fleisch", ["speckwürfel", "bacon", "pancetta", "frühstücksspeck", "durchwachsener speck"], { productId: "speck" }),
  k("chorizo", "Chorizo", "fleisch", ["chorizo-wurst", "paprikawurst"], { productId: "chorizo" }),
  k("schinken", "Kochschinken", "fleisch", ["kochschinken", "schinkenwürfel", "gekochter schinken", "ham"], { productId: "schinken", unitAmounts: { Scheibe: 25 } }),
  k("garnelen", "Garnelen", "fisch", ["garnele", "shrimps", "riesengarnelen", "gambas", "prawns", "shrimp"], { productId: "garnelen" }),
  k("kabeljau", "Kabeljau", "fisch", ["kabeljaufilet", "kabeljaufilets", "seelachsfilet", "fischfilet", "fischfilets", "weißfischfilet", "cod"], { productId: "kabeljau", pieceAmount: 130 }),
  k("thunfisch", "Thunfisch", "fisch", ["thunfisch naturell", "thunfisch aus der dose", "tuna"], { productId: "thunfisch" }),

  // Erweiterung: Gemüse, Obst, Kräuter
  k("erbsen", "Erbsen", "gemuese", ["tiefkühlerbsen", "erbsen tk", "grüne erbsen", "peas"], { productId: "erbsen", gramsPerMl: 0.65 }),
  k("champignons", "Champignons", "gemuese", ["champignon", "pilze", "braune champignons", "weiße champignons", "mushrooms"], { productId: "champignons", pieceAmount: 20 }),
  k("lauch", "Lauch", "gemuese", ["porree", "lauchstange", "lauchstangen", "leek"], { productId: "lauch", pieceAmount: 1, unitAmounts: { Stange: 1, g: 1 / 250 } }),
  k("aubergine", "Aubergine", "gemuese", ["auberginen", "eggplant"], { productId: "aubergine", pieceAmount: 1, unitAmounts: { g: 1 / 300 } }),
  k("gurke", "Gurke", "gemuese", ["salatgurke", "gurken", "salatgurken", "cucumber"], { productId: "gurke", pieceAmount: 1, unitAmounts: { g: 1 / 400 } }),
  k("avocado", "Avocado", "gemuese", ["avocados", "reife avocado"], { productId: "avocado", pieceAmount: 1, unitAmounts: { g: 1 / 200 } }),
  k("spitzkohl", "Spitzkohl", "gemuese", ["weißkohl", "kohl", "cabbage"], { productId: "spitzkohl", pieceAmount: 1, unitAmounts: { Kopf: 1, g: 1 / 800 } }),
  k("blumenkohl", "Blumenkohl", "gemuese", ["blumenkohlröschen", "cauliflower"], { productId: "blumenkohl", pieceAmount: 1, unitAmounts: { Kopf: 1, g: 1 / 700 } }),
  k("limette", "Limette", "obst", ["limetten", "bio-limette", "lime", "limes"], { productId: "limetten", pieceAmount: 1 }),
  k("limettensaft", "Limettensaft", "obst", ["saft einer limette", "lime juice"], { productId: "limetten", pieceAmount: 1, unitAmounts: { ml: 1 / 30, EL: 15 / 30, TL: 5 / 30 } }),
  k("basilikum", "Basilikum", "kraeuter", ["frisches basilikum", "basilikumblätter", "basil"], { productId: "basilikum", pieceAmount: 1, unitAmounts: { Topf: 1, Bund: 1, Handvoll: 0.5, Zweig: 0.1, EL: 0.1, g: 1 / 25 } }),
  k("rucola", "Rucola", "gemuese", ["rauke", "arugula"], { productId: "rucola", unitAmounts: { Handvoll: 25 } }),

  // Erweiterung: Brot, Kühlregal, Trockenware, Konserven, Saucen
  k("burgerbroetchen", "Burger-Brötchen", "getreide", ["burgerbrötchen", "burger-brötchen", "burger buns", "burgerbuns"], { productId: "burgerbroetchen", pieceAmount: 1 }),
  k("baguette", "Baguette", "getreide", ["baguettebrot", "ciabatta", "weißbrot"], { productId: "baguette", pieceAmount: 1, unitAmounts: { g: 1 / 250 } }),
  k("creme-fraiche", "Crème fraîche", "milch", ["crème fraîche", "creme fraiche", "crème fraiche", "schmand", "saure sahne", "sour cream"], { productId: "creme-fraiche", unitAmounts: { Becher: 200 } }),
  k("frischkaese", "Frischkäse", "milch", ["frischkäse", "doppelrahmfrischkäse", "cream cheese"], { productId: "frischkaese" }),
  k("reibekaese", "Reibekäse", "milch", ["reibekäse", "geriebener käse", "gouda", "emmentaler", "pizzakäse", "käse zum überbacken"], { productId: "reibekaese", unitAmounts: { Handvoll: 30 } }),
  k("burrata", "Burrata", "milch", [], { productId: "burrata", pieceAmount: 125 }),
  k("halloumi", "Halloumi", "milch", ["grillkäse", "halloumi-käse"], { productId: "halloumi", pieceAmount: 250 }),
  k("tofu", "Tofu", "huelsenfruechte", ["naturtofu", "tofu natur", "fester tofu"], { productId: "tofu" }),
  k("milch", "Milch", "milch", ["vollmilch", "kuhmilch", "fettarme milch", "milk"], { productId: "milch", gramsPerMl: 1 }),
  k("tortelloni", "Tortelloni", "getreide", ["tortellini", "frische tortelloni"], { productId: "tortelloni" }),
  k("pizzateig", "Pizzateig", "getreide", ["pizza-teig", "frischer pizzateig", "pizza dough"], { productId: "pizzateig", unitAmounts: { Rolle: 400, Packung: 400 } }),
  k("couscous", "Couscous", "getreide", ["cous cous", "couscous-grieß"], { productId: "couscous", gramsPerMl: 0.75 }),
  k("mie-nudeln", "Mie-Nudeln", "getreide", ["mienudeln", "mie nudeln", "eiernudeln", "asianudeln", "ramen-nudeln", "wok-nudeln"], { productId: "mie-nudeln" }),
  k("lasagne", "Lasagneplatten", "getreide", ["lasagneplatten", "lasagne-platten", "lasagneblätter"], { productId: "lasagne", unitAmounts: { Platte: 20 } }),
  k("weisse-bohnen", "Weiße Bohnen", "huelsenfruechte", ["weiße bohnen", "weisse bohnen", "cannellini-bohnen", "cannellinibohnen", "butterbohnen", "white beans"], { productId: "weisse-bohnen" }),
  k("oliven", "Oliven", "konserve", ["schwarze oliven", "grüne oliven", "kalamata-oliven", "olives"], { productId: "oliven" }),
  k("pesto", "Pesto", "sauce", ["pesto genovese", "basilikumpesto", "grünes pesto", "basil pesto"], { productId: "pesto", gramsPerMl: 1 }),

  // Basis-Vorrat
  pantry("salz", "Salz", "gewuerz", ["meersalz", "jodsalz", "salt", "salz und pfeffer", "salz & pfeffer"]),
  pantry("pfeffer", "Pfeffer", "gewuerz", ["schwarzer pfeffer", "pfeffer aus der mühle", "pepper", "black pepper"]),
  pantry("oel", "Öl", "oel", ["öl", "olivenöl", "rapsöl", "sonnenblumenöl", "pflanzenöl", "speiseöl", "sesamöl", "kokosöl", "olive oil", "oil", "vegetable oil"]),
  pantry("zucker", "Zucker", "backen", ["brauner zucker", "rohrzucker", "puderzucker", "vanillezucker", "sugar"]),
  pantry("mehl", "Mehl", "backen", ["weizenmehl", "dinkelmehl", "speisestärke", "stärke", "flour"]),
  pantry("backpulver", "Backpulver", "backen", ["natron"]),
  pantry("essig", "Essig", "sauce", ["balsamico", "balsamicoessig", "weißweinessig", "apfelessig", "vinegar"]),
  pantry("sojasauce", "Sojasauce", "sauce", ["sojasoße", "soja-sauce", "soy sauce"]),
  pantry("senf", "Senf", "sauce", ["mittelscharfer senf", "dijonsenf", "mustard"]),
  pantry("ketchup", "Ketchup", "sauce", []),
  pantry("tomatenmark", "Tomatenmark", "sauce", ["tomato paste"]),
  pantry("honig", "Honig", "sonstiges", ["honey"]),
  pantry("bruehe", "Brühe", "sauce", ["gemüsebrühe", "brühe", "hühnerbrühe", "rinderbrühe", "gemüsefond", "broth", "stock", "vegetable stock"]),
  pantry("wasser", "Wasser", "sonstiges", ["water", "heißes wasser"]),
  pantry("oregano", "Oregano", "gewuerz", []),
  pantry("basilikum-getrocknet", "Basilikum (getrocknet)", "gewuerz", ["getrockneter basilikum"]),
  pantry("thymian", "Thymian", "gewuerz", ["thyme"]),
  pantry("rosmarin", "Rosmarin", "gewuerz", ["rosemary"]),
  pantry("paprikapulver", "Paprikapulver", "gewuerz", ["paprika edelsüß", "paprika rosenscharf", "geräuchertes paprikapulver", "paprika powder"]),
  pantry("kreuzkuemmel", "Kreuzkümmel", "gewuerz", ["kreuzkümmel", "cumin", "gemahlener kreuzkümmel"]),
  pantry("currypulver", "Currypulver", "gewuerz", ["curry", "currypulver", "curry powder"]),
  pantry("kurkuma", "Kurkuma", "gewuerz", ["turmeric"]),
  pantry("zimt", "Zimt", "gewuerz", ["cinnamon"]),
  pantry("muskat", "Muskat", "gewuerz", ["muskatnuss", "nutmeg"]),
  pantry("chili", "Chili", "gewuerz", ["chiliflocken", "chilipulver", "cayennepfeffer", "chili flakes"]),
  pantry("garam-masala", "Garam Masala", "gewuerz", ["garam masala"]),
  pantry("lorbeer", "Lorbeer", "gewuerz", ["lorbeerblatt", "lorbeerblätter", "bay leaf", "bay leaves"]),
  pantry("sesam", "Sesam", "gewuerz", ["sesamsaat", "sesamkörner", "sesame seeds"]),
  pantry("paniermehl", "Paniermehl", "backen", ["semmelbrösel", "panko", "breadcrumbs"]),
  pantry("majoran", "Majoran", "gewuerz", ["marjoram"]),
  pantry("koriander-gemahlen", "Koriander (gemahlen)", "gewuerz", ["gemahlener koriander", "koriandersamen"]),
  pantry("sambal", "Sambal Oelek", "sauce", ["sambal oelek", "chilipaste", "sriracha"]),
  pantry("fischsauce", "Fischsauce", "sauce", ["fish sauce"]),
  pantry("worcestersauce", "Worcestersauce", "sauce", ["worcestershiresauce", "worcestershire sauce"]),
  pantry("ahornsirup", "Ahornsirup", "sonstiges", ["maple syrup", "agavendicksaft"]),
  pantry("dill", "Dill (getrocknet)", "gewuerz", ["getrockneter dill"]),
  pantry("italienische-kraeuter", "Italienische Kräuter", "gewuerz", ["italienische kräuter", "kräuter der provence", "pizzagewürz"]),
];

/** Wörter, die für die Zuordnung keine Rolle spielen („frische, fein gehackte …“). */
export const DESCRIPTORS = new Set(
  (
    "frisch frische frischer frischen frisches groß große großer großen großes klein kleine kleiner kleinen kleines " +
    "mittelgroß mittelgroße mittelgroßer mittelgroßen bio fein feine fein- grob grobe gehackt gehackte gehackter gehackten " +
    "gewürfelt gewürfelte gewürfelten geschält geschälte geschälten getrocknet getrocknete getrockneten gemahlen gemahlene " +
    "gerieben geriebene geriebener geriebenen tk tiefgekühlt tiefgekühlte reif reife weich weiche kalt kalte warm warme " +
    "fresh large small medium chopped diced minced sliced ground dried ripe organic"
  ).split(" "),
);
