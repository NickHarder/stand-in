/**
 * First names the Moby lists lack, written by hand for this extension: names common in the United
 * States, Britain, Ireland, India, East and West Africa, the Middle East, East Asia and Latin
 * America since the 1980s. Same encoding as `first-names.ts`: `Name:g`, g one of f, m or n, and a
 * trailing `*` when the name is also an ordinary English word.
 */
export const EXTRA_FIRST_NAME_ENTRIES: string = [
  // United States and Britain, recent decades.
  "Aiden:m Jayden:m Brayden:m Kayden:m Hayden:n Jaxon:m Ryder:m Easton:m Grayson:m Hudson:m",
  "Carter:m Wyatt:m Bentley:m Kingston:m Declan:m Rowan:n Finley:n Harper:f Aubrey:f Avery:n",
  "Skylar:n Paisley:f Brooklyn:f Kinsley:f Addison:f Aubree:f Nevaeh:f Destiny:f* Serenity:f*",
  "Isla:f Freya:f Poppy:f* Esme:f Imogen:f Niamh:f Aoife:f Saoirse:f Siobhan:f Ciaran:m Oisin:m",
  "Cillian:m Ronan:m Tadhg:m Keisha:f Aaliyah:f Imani:f Deshawn:m Lakisha:f Tyrone:m Jamal:m",
  "Darnell:m Latoya:f Shaniqua:f Trevon:m Malik:m Jada:f Kiara:f Zaire:m Amari:n Jalen:m",
  // South Asia.
  "Priya:f Aarav:m Arjun:m Rohan:m Ananya:f Ishaan:m Vikram:m Deepak:m Sanjay:m Raj:m Rahul:m",
  "Amit:m Anil:m Sunil:m Ravi:m Vijay:m Ajay:m Nikhil:m Pooja:f Neha:f Anjali:f Divya:f Kavya:f",
  "Shreya:f Aditi:f Riya:f Sneha:f Lakshmi:f Meera:f Sita:f Arun:m Karan:m Varun:m Siddharth:m",
  "Aditya:m Harpreet:n Gurpreet:n Manpreet:n Simran:f Jaspreet:n Imran:m Ayesha:f Zainab:f",
  // The Middle East and North Africa.
  "Aisha:f Fatima:f Yusuf:m Amir:m Omar:m Ahmed:m Hassan:m Hussein:m Khalid:m Tariq:m Karim:m",
  "Layla:f Leila:f Mariam:f Noor:f Yasmin:f Samira:f Rania:f Hamza:m Bilal:m Mustafa:m Ibrahim:m",
  // East and Southeast Asia.
  "Wei:n Jing:f Xiao:n Yan:n Hui:n Ming:n Lei:m Jun:n Hao:m Yi:n Hiroshi:m Yuki:n Kenji:m",
  "Takashi:m Haruto:m Sakura:f Yuna:f Aiko:f Ji-woo:n Seo-yeon:f Min-jun:m Ji-hoon:m Hye-jin:f",
  "Donald:m Walter:m Oscar:m Mohamed:m Abdullah:m Dmitry:m Sergey:m Svetlana:f Yulia:f Chiara:f",
  "François:m Chloé:f Élodie:f Jürgen:m Heike:f Anja:f Björn:m Magnus:m Søren:m Mette:f José:m",
  "María:f Lucía:f Raúl:m João:m Tiago:m Inês:f Ying:f Jia:n Yifan:n Hiroko:f Naoko:f Kazuki:m",
  "Nguyen:n Phuong:n Trang:f Siti:f Budi:m Agus:m Kwabena:m Chioma:f Emeka:m Yetunde:f Naledi:f",
  "Minh:n Linh:f Thanh:n Huong:f Tuan:m Duc:m Nguyet:f",
  // Sub-Saharan Africa.
  "Nkechi:f Chinedu:m Oluwaseun:n Olumide:m Adebayo:m Chidi:m Ngozi:f Kwame:m Kofi:m Akua:f",
  "Abena:f Thabo:m Sipho:m Zanele:f Lerato:f Wanjiru:f Njeri:f Kamau:m Amara:f Femi:n Tunde:m",
  // Latin America and Iberia.
  "Santiago:m Mateo:m Thiago:m Valentina:f Camila:f Ximena:f Guadalupe:f Alejandro:m Javier:m",
  "Joaquin:m Sebastian:m Catalina:f Mariana:f Daniela:f Gabriela:f Luciana:f Rodrigo:m",
  // Common names that dictionaries carry with a capital, so the longer list leaves them out.
  "Natalia:f Maya:f* Luna:f* Katelyn:f Kristie:f Latasha:f Tanisha:f Tamika:f Yesenia:f",
  "Liliana:f Marisol:f Maritza:f Mayra:f Manuela:f Rhiannon:f Sian:f Thais:f Lakeisha:f Sylvie:f",
  "Lillie:f Graciela:f Maricela:f Milagros:f Esperanza:f Estela:f Leanne:f Janell:f Isabela:f",
  "Dustin:m Landon:m Dawson:m* Conner:m* Emil:m Ismael:m Ismail:m Mikhail:m Mohammad:m Osvaldo:m",
  "Ramiro:m Rogelio:m Vicente:m Octavio:m Faisal:m Sharif:m Sheldon:m Josue:m Isiah:m Efrain:m",
  "Deandre:m Dewayne:m Jeffery:m Leonel:m Alvaro:m Adolfo:m Aurelio:m Marcelino:m Mariano:m",
  "Mauro:m Lenny:m Rigoberto:m Rocco:m Genaro:m Eliseo:m Reynaldo:m Arnulfo:m Wilfredo:m",
].join(" ");
