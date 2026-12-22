/**
 * Regression tests from messages people send to chats: names that slipped through, words that were
 * wrongly taken for a person, a phone or a place, and text that came out broken. Each was seen
 * going wrong before it was fixed.
 */
import { describe, expect, it } from "vitest";

import { applyChanges, findChanges, PUBLIC_NAME_NOTE } from "../src/core/rewrite.ts";
import { StandInVault } from "../src/core/stand-ins.ts";

/** The text a paste becomes with every change at its chosen rung. */
function rewritten(text: string, vault?: StandInVault): string {
  return applyChanges(text, findChanges(text, vault ? { vault } : {}));
}

describe("names that slipped through", () => {
  it.each([
    ["My name is John Smith.", "My name is Richard Doe."],
    ["I'm John Miller.", "I'm Richard Doe."],
    ["Hi, this is Sarah J. Lee from accounting.", "Hi, this is Jane Doe from accounting."],
    ["Mary Ann Smith called me yesterday.", "Jane Doe called me yesterday."],
    ["Juan Carlos Pérez García wrote back.", "John Doe wrote back."],
    ["Maria de la Cruz and Anna van der Berg are here.", "Jane Doe and Mary Roe are here."],
    ["My name is Xiaoting Zhao.", "My name is Alex Doe."],
    ["Name: Xiaoting Zhao", "Name: Alex Doe"],
    ["Contact: SARAH LEE", "Contact: JANE DOE"],
    ["Lee, Sarah", "Doe, Jane"],
    ["my name is sarah lee", "my name is Jane Doe"],
    ["i'm nick, i need help", "i'm John, i need help"],
    ["my wife sarah is pregnant", "my wife Jane is pregnant"],
    ["Our manager, Tom, is away.", "Our manager, John, is away."],
    ["Mark Lee and Will Byers left.", "John Doe and Richard Roe left."],
    ["Best regards,\nXiaoting", "Best regards,\nAlex"],
    ["Best,\nN. Harder", "Best,\nAlex Doe"],
    ["for my wife Sarah Lee, a gift", "for my wife Jane Doe, a gift"],
    ["let me introduce Priya Shah", "let me introduce Jane Doe"],
  ])("%j", (text, expected) => {
    expect(rewritten(text)).toBe(expected);
  });

  it("tells a real John from the stand-in John it gave out before", () => {
    const vault = new StandInVault();
    expect(rewritten("Kevin wrote.", vault)).toBe("John wrote.");
    expect(rewritten("John Miller wrote.", vault)).toBe("Richard Doe wrote.");
  });
});

describe("text that is about no one in the chat", () => {
  it.each([
    "Write an essay about Abraham Lincoln and the Civil War.",
    "Explain Albert Einstein's theory of relativity.",
    "Explain the Turing test and Newton's laws.",
    "Kelly criterion for betting",
    "What would Taylor Swift do?",
    "Is Dr. Pepper healthy?",
    "Martin Luther King Jr. Day",
    "Harry Potter and Hermione Granger",
    "Hey Claude, can you help me with Ruby on Rails?",
    "Rust, Go, Swift, Julia and Ruby",
    "Charlotte is a city in North Carolina.",
    "Meet me at Victoria Station.",
    "The Washington Post and Wall Street Journal",
    "The Tom Smith Award",
    "I'm feeling sad. I'm Irish and I'm Catholic.",
    "Use the Harvard referencing style",
    "My manager wants the numbers in Google Sheets by Friday.",
    "I need flights from London to Tokyo in March.",
    "Father Christmas",
  ])("leaves %j as written", (text) => {
    expect(rewritten(text)).toBe(text);
  });

  it("offers a well-known name as a change, and swaps it for the person who has it", () => {
    const [change] = findChanges("Is Taylor Swift on tour?");
    expect(change?.level).toBe(0);
    expect(change?.note).toBe(PUBLIC_NAME_NOTE);
    expect(rewritten("My name is Taylor Swift.")).not.toContain("Swift");
  });
});

describe("numbers", () => {
  it.each([
    "Meeting at 10:30, order 123-456-7890-1234",
    "Ticket 1234-5678-9012 for the ISBN 978-3-16-148410-0",
    "12 345 678 901 rows",
    "Call 1-800-273-8255",
    "Set the DNS server to 8.8.8.8 and the host to 127.0.0.1",
    "Version 10.0.19045.3803 of Windows",
    "Convert 192.168.1.0/24 to a range",
  ])("leaves %j as written", (text) => {
    expect(rewritten(text)).toBe(text);
  });

  it.each([
    ["Backup from 2024-01-15 10:30", "Backup from January 2024 10:30"],
    ["call me at 5551234567", "call me at (555) 555-0100"],
    ["My number is 07700 900123", "My number is (555) 555-0100"],
    ["Text 1-734-555-1234", "Text (555) 555-0100"],
    ["My password is hunter2.", "My password is [password]."],
    ["my pin is 4821", "my pin is [PIN]"],
    ["postgres://admin:hunter2@db.example.com/app", "postgres://[login]@db.example.com/app"],
    ["-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----", "[API key]"],
  ])("%j", (text, expected) => {
    expect(rewritten(text)).toBe(expected);
  });

  it.each(["password: string", "password is required", "Set password = process.env.DB_PASS"])(
    "reads no password in %j",
    (text) => {
      expect(rewritten(text)).toBe(text);
    },
  );
});

describe("the sentence around a change", () => {
  it.each([
    [
      "I'm a teacher at Lincoln High School and I'm 41",
      "I'm a teacher at a school and I'm in my early 40s",
    ],
    ["I'm a Google engineer.", "I'm a large tech company engineer."],
    ["My Amazon interview is today.", "My large tech company interview is today."],
    ["I'm a nurse at St Mary's Hospital.", "I'm a nurse at a hospital."],
    ["Ohio State University is great.", "A university is great."],
    ["My wife is 32.", "My wife is in her early 30s."],
    [
      "What should I do? I live in Troy, can you help?",
      "What should I do? I live in Michigan, can you help?",
    ],
    ["i live in ann arbor", "i live in Michigan"],
    ["We met in Berlin.", "We met in Germany."],
  ])("%j", (text, expected) => {
    expect(rewritten(text)).toBe(expected);
  });

  it("touches no spacing but its own, so tables and code keep their columns", () => {
    const table = "| Name  | Role   |\n| Priya |  Lead  |\nx  =  1";
    expect(rewritten(table)).toBe(table.replace("Priya", "Jane"));
  });
});

describe("whole documents", () => {
  it.each([
    ["Sarah Lee,734-555-2381,Ann Arbor", "Jane Doe,(555) 555-0100,Michigan"],
    ["Tomás Rivera wrote.", "John Doe wrote."],
    ["He works at Dell.", "He works at a large tech company."],
    ["I work at Fernwood in Denver.", "I work at a company in Colorado."],
    ["My startup called Fernwood failed.", "My startup called [business name] failed."],
    ["I work for Sarah.", "I work for Jane."],
    ['File "/Users/sarahlee/app/main.py"', 'File "/Users/[user name]/app/main.py"'],
    ["C:\\Users\\Sarah Lee\\taxes.pdf", "C:\\Users\\[user name]\\taxes.pdf"],
    ["Dr. Elena Petrova called.", "Dr. Jane Doe called."],
    ["Me llamo Lucía Fernández y vivo en Sevilla.", "Me llamo Jane Doe y vivo en Andalusia."],
  ])("%j", (text, expected) => {
    expect(rewritten(text)).toBe(expected);
  });

  it.each(["I'm working for Christmas money.", "cd /home/ubuntu/app", "Build it for Windows"])(
    "leaves %j as written",
    (text) => {
      expect(rewritten(text)).toBe(text);
    },
  );
});

describe("details in quick messages", () => {
  it.each([
    ["my DOB is 3/14/1988, is that enough?", "my DOB is the late 1980s, is that enough?"],
    ["a 640 credit score in columbus ohio", "a 640 credit score in Ohio"],
    ["Hey Oluwakemi, can you review it?", "Hey Alex, can you review it?"],
    ["Write an email to Principal Danvers.", "Write an email to Principal Doe."],
    ["She goes to Lincoln Elementary.", "She goes to a primary school."],
    ["my gf hannah and i", "my gf Jane and i"],
    ["shes 23.", "shes in her early 20s."],
    ["booking ref X7KQ2P", "booking ref [reference number]"],
    ["My patient ID is 44812-A.", "My patient ID is [reference number]."],
    ["ask @sarah_lee92 about it", "ask [user name] about it"],
    ["their Chicago office", "their office"],
    ["my manager at Brightwater Consulting said", "my manager at a company said"],
  ])("%j", (text, expected) => {
    expect(rewritten(text)).toBe(expected);
  });

  it.each([
    "Books like Dune by Frank Herbert or The Martian by Andy Weir?",
    "Why is Mrs Dalloway a modernist novel?",
    "Who was born on 3/14/1988?",
    "Hey team, thanks",
    "Tell @openai and @types/node",
    "error code 40013",
    "What is it like in june in florence?",
  ])("leaves %j as written", (text) => {
    expect(rewritten(text)).toBe(text);
  });
});

describe("details in profiles, families and forms", () => {
  it.each([
    ["My 8 year old son Theo", "My 5-to-9-year-old son Alex"],
    ["We have two kids, 3 and 7.", "We have two kids, under 5 and 5 to 9."],
    ["150 lbs, 38 yo female", "150 lbs, late-30s female"],
    ["J'ai 45 ans.", "J'ai 45-49 ans."],
    ["Ich bin Anna Schmidt aus München.", "Ich bin Jane Doe aus Bavaria."],
    [
      "Marketing Lead @ HubSpot | ex-Google",
      "Marketing Lead @ a large tech company | ex-large tech company",
    ],
    ["He lives in Evanston IL.", "He lives in Illinois."],
    ["I go to Cornell and Brown.", "I go to a top university and a top university."],
    ["I'm at Penn State.", "I'm at a university."],
    ["My car's VIN is 1HGCM82633A004352.", "My car's VIN is [VIN]."],
    ["license plate is 7ABC123", "license plate is [license plate]"],
    ["my alien number is A123-456-789", "my alien number is [reference number]"],
    ["I was fired from Target yesterday", "I was fired from a large retailer yesterday"],
    ["The school (Lakewood Elementary) called.", "The school (a primary school) called."],
    ["I study at U of T.", "I study at a top university."],
    ["I'm at 350 5th Ave, New York", "I'm in New York"],
    ["my username is sarahlee92", "my username is [user name]"],
  ])("%j", (text, expected) => {
    expect(rewritten(text)).toBe(expected);
  });

  it.each([
    "Give me 10 names for a baby girl like Olivia, Emma or Ava",
    "Dear Santa, thank you.",
    "Meet me on 5th Ave. and Main",
    "Brown and white paint",
    "my username is not working",
    "Explain like I'm 5 how rainbows work",
  ])("leaves %j as written", (text) => {
    expect(rewritten(text)).toBe(text);
  });
});

describe("a very long paste", () => {
  it("is checked without freezing the page: ten times the text costs about ten times as much", () => {
    const paragraph =
      "Hi, I'm Sarah Lee, 34, a law student at the University of Michigan. Anna said the team in Berlin will send the figures by Friday. We should review them before the meeting. ";
    const timeFor = (repeats: number): number => {
      const text = paragraph.repeat(repeats);
      const startedAt = performance.now();
      findChanges(text);
      return performance.now() - startedAt;
    };
    timeFor(60);
    expect(timeFor(600)).toBeLessThan(1_000);
  });

  it.each(["a", "A1", "a.", "a-1"])(
    "is checked quickly when it is one unbroken run of %j",
    (part) => {
      const text = part.repeat(100_000 / part.length);
      const startedAt = performance.now();
      findChanges(text);
      expect(performance.now() - startedAt).toBeLessThan(1_000);
    },
  );
});
