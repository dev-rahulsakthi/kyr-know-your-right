import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  extractSpokenName,
  formatCnrForSpeech,
  matchFacetByVoice,
  parseOwnOrOtherConsent,
  parseSpokenCnr,
  parseVoiceIntent,
} from "../src/lib/voice-guided";
import { createHandsFreeMachine } from "../src/lib/hands-free-machine";
import { MAX_RECORDING_SECONDS } from "../src/lib/audio-recorder";
import { getCountdownState } from "../src/lib/voice-countdown";
import type {
  SpeechRecognitionInstanceLike,
  WakeWordController,
  WakeWordControllerOptions,
} from "../src/lib/wake-word";

test("parseSpokenCnr converts spoken letters, zero, double five, and Indic number words without guessing", () => {
  const c1 = parseSpokenCnr(
    "M H P U zero one double zero four five two one two zero two four"
  );
  assert.equal(c1.cnr, "MHPU010045212024");
  assert.equal(c1.complete, true);
  assert.equal(c1.validFormat, true);
  assert.equal(c1.missingCount, 0);

  const c2 = parseSpokenCnr("H R K R B 1 triple zero nine four nine two zero two six");
  assert.equal(c2.cnr, "HRKRB10009492026");
  assert.equal(c2.complete, true);
  assert.equal(c2.validFormat, true);

  // Double five + Hindi/Marathi/Tamil/Bengali digits
  const c3 = parseSpokenCnr("M H P U ० १ ० ० double five २ १ २ ० २ ४");
  assert.equal(c3.cnr, "MHPU010055212024");
  assert.equal(c3.validFormat, true);

  const c4 = parseSpokenCnr("M H P U शून्य एक शून्य शून्य चार पांच दो एक दो शून्य दो चार");
  assert.equal(c4.cnr, "MHPU010045212024");
  assert.equal(c4.validFormat, true);

  // Conversational prose around CNR is stripped so only the CNR is extracted
  const c5 = parseSpokenCnr(
    "Hello sir I want to check my CNR number is MHPU010045212024 thank you"
  );
  assert.equal(c5.cnr, "MHPU010045212024");
  assert.equal(c5.validFormat, true);

  const c6 = parseSpokenCnr(
    "Please tell me the status for my case number is M H P U zero one double zero four five two one two zero two four"
  );
  assert.equal(c6.cnr, "MHPU010045212024");
  assert.equal(c6.validFormat, true);

  // Incomplete CNR never guesses missing characters
  const partial = parseSpokenCnr("M H P U zero one zero zero");
  assert.equal(partial.cnr, "MHPU0100");
  assert.equal(partial.complete, false);
  assert.equal(partial.validFormat, false);
  assert.equal(partial.missingCount, 8);

  assert.equal(
    formatCnrForSpeech("mhpu010045212024"),
    "M H P U 0 1 0 0 4 5 2 1 2 0 2 4"
  );
});

test("parseVoiceIntent & parseOwnOrOtherConsent handle yes, no, skip, cancel/stop, and reject silence/unclear", () => {
  assert.equal(parseVoiceIntent("yes"), "yes");
  assert.equal(parseVoiceIntent("हाँ"), "yes");
  assert.equal(parseVoiceIntent("होय"), "yes");
  assert.equal(parseVoiceIntent("ஆம்"), "yes");
  assert.equal(parseVoiceIntent("হ্যাঁ"), "yes");

  assert.equal(parseVoiceIntent("no, change it"), "no");
  assert.equal(parseVoiceIntent("नहीं"), "no");

  assert.equal(parseVoiceIntent("skip"), "skip");
  assert.equal(parseVoiceIntent("छोड़ें"), "skip");

  assert.equal(parseVoiceIntent("cancel"), "cancel");
  assert.equal(parseVoiceIntent("stop"), "cancel");
  assert.equal(parseVoiceIntent("रद्द"), "cancel");
  assert.equal(parseVoiceIntent("நிறுத்து"), "cancel");

  // Silence or unclear speech never counts as yes
  assert.equal(parseVoiceIntent(""), "unknown");
  assert.equal(parseVoiceIntent("   "), "unknown");
  assert.equal(parseVoiceIntent("maybe later"), "unknown");

  assert.equal(parseOwnOrOtherConsent("my own name"), "self");
  assert.equal(parseOwnOrOtherConsent("someone else with permission"), "other");
  assert.equal(parseOwnOrOtherConsent("cancel"), "cancel");
  assert.equal(parseOwnOrOtherConsent("umm"), "unknown");
  assert.equal(parseOwnOrOtherConsent(""), "unknown");
});

test("matchFacetByVoice matches spoken state and district names", () => {
  const states = [
    { value: "MH", label: "Maharashtra" },
    { value: "TN", label: "Tamil Nadu" },
    { value: "DL", label: "Delhi" },
  ];
  assert.equal(matchFacetByVoice("Maharashtra", states)?.value, "MH");
  assert.equal(matchFacetByVoice("Tamil Nadu please", states)?.value, "TN");
  assert.equal(matchFacetByVoice("Mars", states), null);

  assert.equal(extractSpokenName("Please search Rahul Shakti"), "Rahul Shakti");
  assert.equal(extractSpokenName("My name is Priya Sharma."), "Priya Sharma");
  assert.equal(extractSpokenName("Find cases for Amit Kumar please"), "Amit Kumar");
});

test("hands-free machine supports onWakePrompt, continueFollowUp: false, and cancelActiveTurnToWaiting", async () => {
  let wakeActive = false;
  const states: string[] = [];
  const spoken: string[] = [];
  let triggerWakeCb: ((matchedPhrase: string) => void) | null = null;

  const machine = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    createWakeController: (opts: WakeWordControllerOptions): WakeWordController => {
      triggerWakeCb = opts.onWake;
      return {
        start: () => {
          wakeActive = true;
        },
        stop: () => {
          wakeActive = false;
        },
        abortAndWaitForEnd: async () => {
          wakeActive = false;
        },
        isRunning: () => wakeActive,
      };
    },
    recognitionFactory: () => null as unknown as SpeechRecognitionInstanceLike,
    playChime: async () => {},
    preRecordDelayMs: 0,
    postSpeakDelayMs: 0,
    onWakePrompt: async () => "Please tell your CNR number.",
    startRecorder: async (opts) => {
      setTimeout(() => {
        opts.onComplete({
          wavBlob: new Blob([new Uint8Array(4000)], { type: "audio/wav" }),
          speechDetected: true,
          reason: "silence",
        });
      }, 10);
      return {
        stop: async () => {},
        abort: async () => {},
      };
    },
    sendAudio: async () => ({
      ok: true,
      reply: "Cancelled.",
      replyLanguage: "en-IN",
      continueFollowUp: false,
    }),
    sendTextQuestion: async () => ({ ok: false }),
    speakReply: async (text) => {
      spoken.push(text);
    },
    onSnapshot: (snap) => {
      states.push(snap.state);
    },
  });

  machine.turnOn();
  assert.equal(wakeActive, true);
  triggerWakeCb!("hey kural");

  await new Promise((r) => setTimeout(r, 120));
  assert.ok(spoken.includes("Please tell your CNR number."));
  assert.ok(spoken.includes("Cancelled."));
  // Returned directly to WAITING_FOR_WAKE after continueFollowUp: false
  assert.equal(states[states.length - 1], "WAITING_FOR_WAKE");
  await machine.turnOff();

  // Also verify cancelActiveTurnToWaiting cancels RECORDING back to WAITING_FOR_WAKE
  let aborted = false;
  const recStates: string[] = [];
  let trigger2: ((m: string) => void) | null = null;
  const machine2 = createHandsFreeMachine({
    getLanguageCode: () => "en-IN",
    createWakeController: (opts: WakeWordControllerOptions): WakeWordController => {
      trigger2 = opts.onWake;
      return {
        start: () => {},
        stop: () => {},
        abortAndWaitForEnd: async () => {},
        isRunning: () => true,
      };
    },
    recognitionFactory: () => null as unknown as SpeechRecognitionInstanceLike,
    playChime: async () => {},
    preRecordDelayMs: 0,
    postSpeakDelayMs: 0,
    startRecorder: async () => ({
      stop: async () => {},
      abort: async () => {
        aborted = true;
      },
    }),
    sendAudio: async () => ({ ok: false }),
    sendTextQuestion: async () => ({ ok: false }),
    speakReply: async () => {},
    onSnapshot: (snap) => recStates.push(snap.state),
  });
  machine2.turnOn();
  trigger2!("hey kural");
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(recStates[recStates.length - 1], "RECORDING");
  await machine2.cancelActiveTurnToWaiting();
  assert.equal(aborted, true);
  assert.equal(recStates[recStates.length - 1], "WAITING_FOR_WAKE");
  await machine2.turnOff();
});

test("KyrWorkspace wires emergency-first routing, screen-switch cancellation, and a single wake listener", () => {
  const workspaceSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/KyrWorkspace.tsx"),
    "utf8"
  );
  // Single useHandsFree hook
  assert.equal((workspaceSrc.match(/useHandsFree\(/g) || []).length, 1);
  // Screen-switch cancellation
  assert.match(workspaceSrc, /caseVoiceHandlerRef\.current\?\.cancel\(\)/);
  assert.match(workspaceSrc, /cancelActiveTurnToWaiting\(\)/);
  // Emergency check runs before routing to case handlers
  assert.match(workspaceSrc, /if \(hasEmergencySignal\(question\)\)[\s\S]*?else if \(screenHandler\) \{\s*return await screenHandler\.onTranscript/);
  // Unlimited recording time limit
  assert.equal(MAX_RECORDING_SECONDS, 0);
  assert.equal(getCountdownState(45, true, MAX_RECORDING_SECONDS).showCountdown, false);
});
