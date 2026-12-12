import assert from "node:assert/strict";
import test from "node:test";
import {
  convertIndicNumerals,
  detectSensitiveCredential,
  formatDigitsForReadback,
  formatUtrGrouped,
  isLuhnValidCard,
  maskAccountLast4,
  normalizeSpokenAmount,
  normalizeSpokenDigits,
  normalizeSpokenPhone,
  normalizeSpokenText,
  normalizeSpokenUpi,
  validatePhone10,
  validateUtr,
} from "../src/lib/spoken-numbers";

test("spoken-number normaliser handles 5 languages, Indic numerals, and double/triple", () => {
  assert.equal(convertIndicNumerals("१२३"), "123");
  assert.equal(normalizeSpokenDigits("nine eight double five zero one"), "985501");
  assert.equal(normalizeSpokenDigits("triple zero four two"), "00042");
  assert.equal(normalizeSpokenDigits("नौ आठ डबल पाँच शून्य एक"), "985501");
  assert.equal(normalizeSpokenDigits("ஒன்று இரண்டு மூன்று நான்கு ஐந்து"), "12345");
  assert.equal(normalizeSpokenDigits("এক দুই তিন চার পাঁচ"), "12345");
});

test("spoken amounts, UPI IDs, and phone numbers normalise cleanly", () => {
  assert.equal(normalizeSpokenAmount("25 thousand"), 25000);
  assert.equal(normalizeSpokenAmount("pachchis hazaar"), 25000);
  assert.equal(normalizeSpokenAmount("1.5 lakh"), 150000);
  assert.equal(normalizeSpokenAmount("two crore"), 20000000);
  assert.equal(normalizeSpokenUpi("fraud nine nine at okaxis"), "fraud99@okaxis");
  assert.equal(normalizeSpokenPhone("+91 98765 43210"), "9876543210");
  assert.equal(normalizeSpokenPhone("098765 43210"), "9876543210");
  assert.equal(
    normalizeSpokenText("I sent pachchis hazaar to fraud nine nine at okaxis"),
    "I sent ₹25000 to fraud99@okaxis"
  );
});

test("UTR and phone validation", () => {
  assert.deepEqual(validateUtr("4123 5678 9012"), { ok: true, value: "412356789012" });
  assert.equal(validateUtr("41235678").ok, false);
  assert.deepEqual(validatePhone10("+91 98765 43210"), { ok: true, value: "9876543210" });
  assert.equal(validatePhone10("12345").ok, false);
});

test("redaction strips OTP, PIN, CVV, Luhn card, PAN, and keyword-gated Aadhaar but keeps UTR", () => {
  assert.equal(formatUtrGrouped("412356789012"), "4123 5678 9012");
  assert.equal(formatDigitsForReadback("412356789012"), "4123, 5678, 9012");
  assert.equal(maskAccountLast4("12345678901234"), "XXXX1234");
  assert.equal(isLuhnValidCard("4532015112830366"), true);

  const otp = detectSensitiveCredential("My OTP is 482910 and UTR is 412356789012");
  assert.equal(otp.detected, true);
  assert.equal(otp.sanitized.includes("482910"), false);
  assert.equal(otp.sanitized.includes("412356789012"), true);

  const pan = detectSensitiveCredential("My PAN ABCDE1234F");
  assert.equal(pan.detected, true);
  assert.equal(pan.sanitized.includes("ABCDE1234F"), false);

  const aadhaar = detectSensitiveCredential("My Aadhaar number 1234 5678 9012");
  assert.equal(aadhaar.detected, true);
  assert.equal(aadhaar.sanitized.includes("9012"), false);
});
