/**
 * Common surnames, hand-written for this extension from the ones most often met in the United States,
 * Britain and their immigrant communities. A first name that is also a word ("Mark", "Will", "Rose")
 * is read as a name at the start of a sentence only before one of these: "Mark Lee called", not
 * "Mark Complete". Surnames that are themselves everyday words are left out.
 */
export const COMMON_SURNAMES: ReadonlySet<string> = new Set(
  [
    "Smith Johnson Williams Jones Garcia Miller Davis Rodriguez Martinez Hernandez Lopez Gonzalez",
    "Wilson Anderson Thomas Taylor Moore Jackson Martin Lee Perez Thompson Harris Sanchez Clark",
    "Ramirez Lewis Robinson Walker Allen Wright Scott Torres Nguyen Flores Adams Nelson Baker",
    "Rivera Campbell Mitchell Carter Roberts Gomez Phillips Evans Turner Diaz Parker Cruz Edwards",
    "Collins Reyes Stewart Morris Morales Murphy Rogers Gutierrez Ortiz Morgan Cooper Peterson",
    "Bailey Reed Kelly Howard Ramos Kim Cox Ward Richardson Watson Brooks Chavez Bennett Mendoza",
    "Ruiz Hughes Alvarez Castillo Sanders Patel Myers Ross Foster Jimenez Powell Jenkins Perry",
    "Russell Sullivan Bell Coleman Butler Henderson Barnes Gonzales Fisher Vasquez Simmons Romero",
    "Jordan Patterson Alexander Hamilton Graham Reynolds Griffin Wallace Moreno Cole Hayes Bryant",
    "Herrera Gibson Ellis Tran Medina Aguilar Stevens Murray Ford Castro Marshall Owens Harrison",
    "Fernandez Kennedy Wells Vargas Henry Chen Freeman Webb Tucker Guzman Burns Crawford Olson",
    "Simpson Porter Hunter Gordon Mendez Silva Shaw Snyder Mason Dixon Munoz Hicks Holmes Palmer",
    "Wagner Black Robertson Boyd Stone Salazar Fox Warren Mills Meyer Rice Schmidt Garza Daniels",
    "Ferguson Nichols Stephens Soto Weaver Ryan Gardner Payne Grant Dunn Kelley Spencer Hawkins",
    "Arnold Pierce Hansen Peters Santos Hart Bradley Knight Elliott Cunningham Duncan Armstrong",
    "Hudson Carroll Lane Riley Andrews Alvarado Ray Delgado Berry Perkins Hoffman Johnston Matthews",
    "Pena Richards Contreras Willis Carpenter Lawrence Sandoval Guerrero George Chapman Rios Estrada",
    "Ortega Watkins Greene Nunez Wheeler Valdez Harper Burke Larson Santiago Maldonado Morrison",
    "Singh Khan Shah Kumar Sharma Gupta Ali Ahmed Hussain Begum Kaur Wang Li Zhang Liu Yang Huang",
    "Zhao Wu Zhou Park Choi Tanaka Suzuki Sato Davies Hughes O'Brien O'Connor O'Neill Byrne Walsh",
    "MacDonald McDonald Fraser Hall Hill Green Harder King White Brown Wood Cohen Levy Friedman",
  ].flatMap((line) => line.split(" ")),
);
