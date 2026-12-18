/**
 * The recognizers ported from Microsoft Presidio: each takes its identifier, with a context word
 * where its format is common, and each leaves a look-alike that fails its checksum or has no
 * context word near it.
 */
import { describe, expect, it } from "vitest";

import { applyChanges, findChanges } from "../src/core/rewrite.ts";
import { sha256 } from "../src/core/sha256.ts";

/** The text a paste becomes with every change at its chosen rung. */
function rewritten(text: string): string {
  return applyChanges(text, findChanges(text));
}

describe("SHA-256", () => {
  it("hashes as the standard says", () => {
    const digest = sha256(new TextEncoder().encode("abc"));
    const hex = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    expect(hex).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("health numbers", () => {
  it("swaps an NHS number with its checksum and a context word, and leaves a phone-like one", () => {
    expect(rewritten("My NHS number is 943 476 5919.")).toBe("My NHS number is [NHS number].");
    expect(rewritten("My NHS number is 943 476 5918.")).not.toContain("[NHS number]");
  });

  it("swaps a Medicare Beneficiary Identifier, and an Australian Medicare number", () => {
    expect(rewritten("MBI 1EG4-TE5-MK73 on the card.")).toBe("MBI [Medicare number] on the card.");
    expect(rewritten("Medicare card 2123 45670 1.")).toBe("Medicare card [Medicare number].");
  });

  it("swaps a DEA number only with its checksum and a context word", () => {
    expect(rewritten("My DEA number is AB1234563.")).toBe("My DEA number is [DEA number].");
    expect(rewritten("My DEA number is AB1234564.")).toBe("My DEA number is AB1234564.");
    expect(rewritten("Order AB1234563 shipped.")).toBe("Order AB1234563 shipped.");
  });
});

describe("tax and identity numbers", () => {
  it("swaps an ITIN, a Canadian SIN, an Australian TFN, an Aadhaar and a PAN", () => {
    expect(rewritten("ITIN 912-70-1234.")).toBe("ITIN [ITIN].");
    expect(rewritten("SIN: 130-692-544.")).toBe("SIN: [SIN].");
    expect(rewritten("My tax file number is 123 456 782.")).toBe("My tax file number is [TFN].");
    expect(rewritten("Aadhaar 2341 2341 2346.")).toBe("Aadhaar [Aadhaar number].");
    expect(rewritten("PAN ABCPD1234E.")).toBe("PAN [PAN].");
  });

  it("swaps a passport or licence number only beside its word", () => {
    expect(rewritten("Passport C03005988, expires 2030.")).toContain("[passport number]");
    expect(rewritten("My driver's license is D1234567.")).toBe(
      "My driver's license is [driver's license].",
    );
    expect(rewritten("Ticket C03005988 is open.")).toBe("Ticket C03005988 is open.");
  });
});

describe("bank numbers", () => {
  it("swaps a routing number with its checksum and an account number beside its word", () => {
    expect(rewritten("Routing 021000021, account 12345678901.")).toBe(
      "Routing [routing number], account [account number].",
    );
    expect(rewritten("The build 12345678901 failed.")).toBe("The build 12345678901 failed.");
  });
});

describe("wallets, devices and profiles", () => {
  it("swaps Bitcoin addresses that pass their checksums, and Ethereum addresses", () => {
    expect(rewritten("Send it to 1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2 please.")).toBe(
      "Send it to [wallet address] please.",
    );
    expect(rewritten("Or bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq.")).toBe(
      "Or [wallet address].",
    );
    expect(rewritten("Not 1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN3 though.")).toBe(
      "Not 1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN3 though.",
    );
    expect(rewritten("Wallet 0x742d35Cc6634C0532925a3b844Bc454e4438f44e.")).toBe(
      "Wallet [wallet address].",
    );
  });

  it("swaps a MAC address, but not the broadcast address", () => {
    expect(rewritten("My laptop is 00:1A:2B:3C:4D:5E.")).toBe("My laptop is [MAC address].");
    expect(rewritten("Broadcast is FF:FF:FF:FF:FF:FF.")).toBe("Broadcast is FF:FF:FF:FF:FF:FF.");
  });

  it("swaps a link to a person's profile, and leaves a link to a project", () => {
    expect(rewritten("See linkedin.com/in/maria-gonzalez for my CV.")).toBe(
      "See [profile link] for my CV.",
    );
    expect(rewritten("Find me at https://github.com/mgonzalez.")).toBe(
      "Find me at [profile link].",
    );
    expect(rewritten("The bug is in https://github.com/acme/widgets/issues/4.")).toBe(
      "The bug is in https://github.com/acme/widgets/issues/4.",
    );
  });
});
