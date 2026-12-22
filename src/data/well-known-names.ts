/**
 * Names that point to no one in the chat: public figures, authors, scientists and characters people
 * ask about ("Explain Albert Einstein's theory"), brands made of a person's name, and terms named
 * after somebody. A hand-written list for this extension; they are left as written, and offered as a
 * change where the person wants one. The owner may extend it.
 */
export const WELL_KNOWN_NAMES: ReadonlySet<string> = new Set(
  [
    // Science, mathematics and computing.
    "Albert Einstein|Isaac Newton|Marie Curie|Charles Darwin|Ada Lovelace|Alan Turing|Nikola Tesla",
    "Stephen Hawking|Richard Feynman|Carl Sagan|Neil deGrasse Tyson|Niels Bohr|Max Planck|Rosalind Franklin",
    "Florence Nightingale|Louis Pasteur|Gregor Mendel|Thomas Edison|Alexander Fleming|Jane Goodall",
    "Katherine Johnson|Grace Hopper|Donald Knuth|Linus Torvalds|Tim Berners-Lee|Claude Shannon",
    "John von Neumann|Robert Oppenheimer|Werner Heisenberg|Erwin Schrödinger|James Watson|Francis Crick",
    "Blaise Pascal|George Boole|Thomas Bayes|Daniel Kahneman|Sigmund Freud|Carl Jung|Ivan Pavlov",
    "Jean Piaget|Abraham Maslow|Noam Chomsky|Robert Martin|Martin Fowler|Kent Beck|Neil Armstrong",
    // Leaders and history.
    "Abraham Lincoln|George Washington|Thomas Jefferson|Benjamin Franklin|Alexander Hamilton",
    "Theodore Roosevelt|Franklin Roosevelt|Eleanor Roosevelt|Ronald Reagan|Richard Nixon|Jimmy Carter",
    "John Adams|Andrew Jackson|John Kennedy|Lyndon Johnson|Bill Clinton|Hillary Clinton|George Bush",
    "Barack Obama|Michelle Obama|Donald Trump|Joe Biden|Kamala Harris|Bernie Sanders|Nancy Pelosi",
    "Martin Luther King|Martin Luther|Malcolm X|Rosa Parks|Harriet Tubman|Frederick Douglass|Susan Anthony",
    "Winston Churchill|Margaret Thatcher|Tony Blair|Boris Johnson|Keir Starmer|Rishi Sunak|Theresa May",
    "Queen Elizabeth|Queen Victoria|King Charles|Prince William|Prince Harry|Princess Diana|Anne Boleyn",
    "Angela Merkel|Emmanuel Macron|Vladimir Putin|Volodymyr Zelensky|Justin Trudeau|Nelson Mandela",
    "Mahatma Gandhi|Indira Gandhi|Narendra Modi|Karl Marx|Adam Smith|Joseph Stalin|Vladimir Lenin",
    "Adolf Hitler|Benito Mussolini|Anne Frank|Julius Caesar|Marcus Aurelius|Napoleon Bonaparte",
    "Joan of Arc|Marco Polo|Christopher Columbus|Che Guevara|Fidel Castro|Greta Thunberg|Malala Yousafzai",
    "John Locke|Thomas Hobbes|David Hume|Immanuel Kant|John Rawls|Friedrich Nietzsche|Milton Friedman",
    "Ruth Bader Ginsburg|John Maynard Keynes|Florence Kelley|Henry Kissinger|Pope Francis",
    // Writers.
    "William Shakespeare|Jane Austen|Charles Dickens|Charlotte Bronte|Charlotte Brontë|Emily Bronte",
    "Emily Brontë|Emily Dickinson|Virginia Woolf|James Joyce|Oscar Wilde|George Orwell|Mark Twain",
    "Ernest Hemingway|John Steinbeck|Toni Morrison|Maya Angelou|Sylvia Plath|Edgar Allan Poe|Walt Whitman",
    "Robert Frost|Harper Lee|Mary Shelley|Agatha Christie|Stephen King|Dan Brown|Neil Gaiman",
    "Margaret Atwood|Kurt Vonnegut|Franz Kafka|Leo Tolstoy|Fyodor Dostoevsky|Anton Chekhov|Victor Hugo",
    "Gabriel García Márquez|Haruki Murakami|James Baldwin|Langston Hughes|Arthur Conan Doyle|Roald Dahl",
    "Lewis Carroll|Bram Stoker|Rudyard Kipling|Ray Bradbury|Isaac Asimov|Douglas Adams|Terry Pratchett",
    "Sally Rooney|Colleen Hoover|Malcolm Gladwell|James Clear|Dale Carnegie|Stephen Covey|Brené Brown",
    // Art, music, film and sport.
    "Leonardo da Vinci|Vincent van Gogh|Claude Monet|Pablo Picasso|Salvador Dali|Frida Kahlo|Andy Warhol",
    "Johann Sebastian Bach|Ludwig van Beethoven|Wolfgang Amadeus Mozart|Frederic Chopin|Hans Zimmer",
    "John Williams|Taylor Swift|Michael Jackson|Elvis Presley|Bob Dylan|David Bowie|Freddie Mercury",
    "Elton John|Paul McCartney|John Lennon|Billie Eilish|Olivia Rodrigo|Harry Styles|Kendrick Lamar",
    "Ariana Grande|Justin Bieber|Whitney Houston|Mariah Carey|Bruno Mars|Ed Sheeran|Dolly Parton",
    "Billy Joel|Bruce Springsteen|Jimi Hendrix|Kurt Cobain|Lana Del Rey|Sabrina Carpenter|Miley Cyrus",
    "Steven Spielberg|Christopher Nolan|Quentin Tarantino|Martin Scorsese|Stanley Kubrick|Wes Anderson",
    "Alfred Hitchcock|Walt Disney|Tom Hanks|Tom Cruise|Leonardo DiCaprio|Meryl Streep|Morgan Freeman",
    "Marilyn Monroe|Audrey Hepburn|Ryan Reynolds|Emma Watson|Margot Robbie|Dwayne Johnson|Robin Williams",
    "Michael Jordan|LeBron James|Kobe Bryant|Stephen Curry|Serena Williams|Roger Federer|Rafael Nadal",
    "Novak Djokovic|Lionel Messi|Cristiano Ronaldo|David Beckham|Tom Brady|Patrick Mahomes|Travis Kelce",
    "Simone Biles|Usain Bolt|Tiger Woods|Muhammad Ali|Mike Tyson|Lewis Hamilton|Max Verstappen|Babe Ruth",
    // Business, media and food.
    "Steve Jobs|Bill Gates|Elon Musk|Jeff Bezos|Mark Zuckerberg|Tim Cook|Sam Altman|Warren Buffett",
    "Charlie Munger|Henry Ford|Andrew Carnegie|Peter Drucker|Paul Graham|Peter Thiel|Satya Nadella",
    "Sundar Pichai|Jensen Huang|Dario Amodei|Simon Sinek|Tim Ferriss|Joe Rogan|Oprah Winfrey|Jon Stewart",
    "Stephen Colbert|Jimmy Fallon|David Attenborough|Jordan Peterson|Kim Kardashian|Kylie Jenner|Dave Ramsey",
    "Gordon Ramsay|Julia Child|Jamie Oliver|Martha Stewart|Anthony Bourdain|Nigella Lawson|Ina Garten",
    // People the public prompts of two open data sets ask about more than once.
    "LeBron James|Lebron James|Sachin Tendulkar|Adam Sandler|Suzanne Collins|Larry Bird|Ayrton Senna",
    "Nicola Yoon|Jon Rahm|John Rahm|Brandon Sanderson|Veronica Roth|Scarlett Johansson|George Lucas",
    "Will Ferrell|Alfred Nobel|Gillian Anderson|David Duchovny|Robert Jordan|Robert Kiyosaki",
    "Octavia Butler|Bobby Moore|Denzel Washington|Ernest Rutherford|Michael Faraday|Jerry Seinfeld",
    "Larry David|William Gibson|Ann M. Martin|Joe Abercrombie|Matt Damon|George Clooney|Simon Bolivar",
    "Brad Pitt|Angie Thomas|Miles Davis|Billie Holiday|Billy Holiday|Tyson Fury|Nick Saban",
    "Stephenie Meyer|Stephanie Meyer|Elizabeth Taylor|Michael Schumacher|Michael Phelps|Ian McEwan",
    "Angus Young|Stevie Ray Vaughan|Bill Murray|Fernando Alonso|Andre Agassi|Ricky Ponting|Anil Kumble",
    "Benjamin Disraeli|Hank Williams|John Cena|Elizabeth Blackwell|Leo Messi|Rory McIlroy|Rory Mcilroy",
    "Abdul Kalam|Joel Embiid|Ansel Adams|Gavin Newsom|Daniel Ricciardo|Jordan Spieth|Morgan Wallen",
    "Thomas Rhett|Selena Gomez|Kelly Slater|Joe Montana|Eddie Van Halen|Maria Sharapova|Steffi Graf",
    "Venus Williams|Elie Wiesel|Max Weber|Kevin Kwan|Kevin Durant|Harrison Ford|Otto von Bismarck",
    "Allan Kardec|Bob Marley|Keanu Reeves|Alanis Morissette|Viktor Hovland|Cormac McCarthy|Sanna Marin",
    "Yasser Arafat|Haile Selassie|Barack Obama|Rohit Sharma|Virat Kohli|Kyler Murray|Osama bin Laden",
    // Characters.
    "John Wick|Dana Scully|Fox Mulder|Robert Baratheon|Catelyn Stark|Ned Stark|Luna Lovegood|Jack Sparrow",
    "Harry Bosch|Jacob Black|William Riker|Marty McFly|Effie Trinket|Beatrice Prior|Mona Lisa|Don Quijote",
    "Don Quixote|Micky Mouse|Hermann Hesse|Kiana Kaslana|Morty Smith|Rick Sanchez",
    "Mrs Dalloway|Mr Darcy|Mr Bennet|Mrs Bennet|Mr Rochester|Dr Watson|Dr Jekyll|Mr Hyde|Mr Bean|Miss Marple|Mrs Doubtfire|Dr Strange|Dr Seuss|Dr Phil|Dr Pepper",
    "Edmund Hillary|Ernest Shackleton|Roald Amundsen|Amelia Earhart|Jacques Cousteau",
    "Sherlock Holmes|John Watson|Harry Potter|Hermione Granger|Ron Weasley|Albus Dumbledore|Severus Snape",
    "Draco Malfoy|Luke Skywalker|Darth Vader|Han Solo|Princess Leia|James Bond|Indiana Jones|Tony Stark",
    "Peter Parker|Bruce Wayne|Clark Kent|Steve Rogers|Austin Powers|Homer Simpson|Bart Simpson|Ted Lasso",
    "Walter White|Michael Scott|Jay Gatsby|Nick Carraway|Daisy Buchanan|Atticus Finch|Holden Caulfield",
    "Elizabeth Bennet|Jane Eyre|Lady Macbeth|Romeo Montague|Juliet Capulet|Frodo Baggins|Bilbo Baggins",
    "Katniss Everdeen|Percy Jackson|Bella Swan|Edward Cullen|Mary Poppins|Peter Pan|Robin Hood|Tom Sawyer",
    "Huckleberry Finn|Charlie Brown|Mickey Mouse|Donald Duck|Mario Kart|Jon Snow|Arya Stark|Lara Croft",
    // Brands, places and terms made of a person's name.
    "Jack Daniel|Jack Daniels|Johnnie Walker|Jim Beam|Ben Jerry|Tim Hortons|Trader Joe|Aunt Jemima",
    "Calvin Klein|Ralph Lauren|Tommy Hilfiger|Michael Kors|Kate Spade|Tom Ford|Hugo Boss|Harley Davidson",
    "Charles Schwab|Morgan Stanley|John Deere|Aston Martin|Lloyds Bank|Mary Kay|Marks Spencer|Fannie Mae",
    "Freddie Mac|Sallie Mae|Monte Carlo|Monte Cristo|Santa Claus|Uncle Sam|Mother Teresa|Virgin Mary",
    "Jesus Christ|Myers Briggs|Dow Jones|Ruth Chris|Wendy Williams|Taylor Series|John Hancock|Simon Says",
    "Dr. Pepper|Dr Pepper|Dr. Seuss|Dr Seuss|Dr. Strange|Dr. Phil|Dr. Who|Dr. Dre|Mr. Bean|Mr Bean",
    "Mr. Beast|Mr. Darcy|Mr. Rogers|Mr. Potato Head|Mrs. Doubtfire|Miss Universe|Miss America|Miss World",
    "Miss Piggy|Father Christmas|Father Time|Mercedes Benz|Santiago de Compostela|Alice in Wonderland",
    "Denver Nuggets|Denver Broncos|Dallas Cowboys|Dallas Mavericks|Alice and Bob|Alice, Bob|Marie Kondo",
    "Dewey Decimal|Beverly Hills|Virginia Beach|Lake Erie|Joan Jett|Jenny Craig|Roth Ira|Kelly Blue Book",
  ].flatMap((line) => line.split("|")),
);

/**
 * Things named after people, or by words that are first names: makes of car, brands, dishes, tests.
 * They are read whole and never as a person, unless the text introduces one by that name.
 */
export const NAMED_THINGS: ReadonlySet<string> = new Set(
  [
    "Chuck E. Cheese|Alfa Romeo|Betty Crocker|Eggs Benedict|Chicken Alfredo|Fettuccine Alfredo|Caesar Salad|Uncle Ben",
    "Jose Cuervo|Edward Jones|Levi Strauss|Kaplan Meier|Marshall Plan|Amber Alert|Stanley Cup|Tom Collins",
    "Shirley Temple|Arnold Palmer|Granny Smith|Lazy Susan|Jack Russell|King Charles|Big Ben|Wells Fargo",
    "Barnes and Noble|Barnes & Noble|Ben and Jerry|Ben & Jerry|Victoria Secret|Bloody Mary|Hail Mary",
    "Beef Wellington|Allen Key|Allen Wrench|Phillips Head|Christmas Eve|Easter Sunday|Tony Awards",
    "Emmy Awards|Oscar Night|Vera Bradley|Vera Wang|Donna Karan|Eddie Bauer|Laura Ashley|Paul Smith",
    "Ted Baker|Marc Jacobs|Jimmy Choo|Oscar Mayer|Sara Lee|Duncan Hines|Jimmy Dean|Jimmy John|Papa John",
    "Little Caesars|Dave and Buster|Ruth Chris|Carl Jr|Stella Artois|Captain Morgan|Evan Williams",
    "Samuel Adams|Sam Adams|Dolly Zoom|Venn Diagram|Adam Optimizer|Ada Lovelace|Murphy Bed|Adirondack Chair",
    "Fannie May|Mason Jar|Mason Jars|Maxwell House|Dixie Cup|Charlotte Hornets|Orlando Magic|Austin City",
    "Gordon Setter|Carolina Panthers|Holland America|Dallas Stars|Savannah Bananas|Houston Rockets",
  ].flatMap((line) => line.split("|")),
);

/** Last words that make the words before them a thing's name: "Bay Area", "Boston Red Sox". */
export const LAST_WORDS_OF_THINGS =
  /^(?:League|Area|Assistant|Linux|Empire|Wings|Sox|Services|Flow|List|Harbor|National|United|Panthers|Braves|Bulldogs|Capitals|Lightning|Rays|Buccaneers|Bulls|Bears|Tigers|Lions|Eagles|Giants|Kings|Rangers|Ring|Golf|Resort|Space|Telescope|Dragon|Rhino|Turtle|Liga|Gras|Jam|Alert|Awards?|Bros|Theorem|Studios?|Records|Magazine|Museum|Edition|Pro|Plus|Max|Ultra|Desktop|Cloud|Protocol|Framework|Kart|Bowl|Series|Trophy|Cup)$/;

/** Makes of car and of computer that are first names: a capitalised word after one is a model. */
export const MAKES_THAT_ARE_NAMES: ReadonlySet<string> = new Set(
  "Ford Lincoln Mercedes Bentley Dell Tesla Chevy Chrysler Lotus Seat Skoda Kia Acer Dodge Audi Renault".split(
    " ",
  ),
);

/** One name that one famous figure has, read as somebody else's only where cued. */
export const FAMOUS_BY_ONE_NAME: ReadonlySet<string> = new Set(
  `Napoleon Aristotle Cleopatra Darwin Moses Hercules Athena Othello Romeo Ophelia Sherlock Madonna
  Cher Zelda Garfield Lincoln Bentley Caesar Benedict Alfredo Nero Augustus Venus Haskell Perl Bing
  Socrates Plato Homer Achilles Apollo Macbeth Hamlet Asia Nike Audi Renault Thor Artemis Mac Elvis`.split(
    /\s+/,
  ),
);

/** Tools, languages and products that are also first names, read as names only where cued. */
export const TOOL_NAMES: ReadonlySet<string> = new Set([
  "Ada",
  "Alexa",
  "Amber",
  "Cassandra",
  "Crystal",
  "Ember",
  "Hudson",
  "Hugo",
  "Iris",
  "Jasmine",
  "Julia",
  "Nova",
  "Mercedes",
  "Pascal",
  "Ruby",
  "Travis",
  "Vega",
]);
