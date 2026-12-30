/**
 * Published word error rates for Indian-language speech recognition. Nothing here was measured by us.
 *
 * Source: Bhogale et al., "Vistaar: Diverse Benchmarks and Training Sets for Indian Language ASR",
 * Interspeech 2023, arXiv:2305.15386, tables 3 and 4. `null` means the paper reports no number.
 */
export const VISTAAR = {
  paper: "https://arxiv.org/abs/2305.15386",
  code: "https://github.com/AI4Bharat/vistaar",
};

export type AsrRow = { system: string; open: boolean; scores: (number | null)[] };

export const HINDI = {
  columns: ["Kathbath", "Kathbath-Hard", "FLEURS", "CommonVoice", "IndicTTS", "MUCS", "Gramvaani", "Average"],
  rows: [
    { system: "IndicWhisper", open: true, scores: [10.3, 12.0, 11.4, 15.0, 7.6, 12.0, 26.8, 13.6] },
    { system: "Nvidia Conformer, large", open: true, scores: [12.7, 14.2, 15.7, 21.2, 12.2, 11.8, 42.6, 18.6] },
    { system: "Nvidia Conformer, medium", open: true, scores: [14.0, 15.6, 19.4, 20.4, 12.3, 12.4, 41.3, 19.4] },
    { system: "Azure Speech to Text", open: false, scores: [13.6, 15.1, 24.3, 14.6, 15.2, 15.1, 42.3, 20.0] },
    { system: "IndicWav2Vec", open: true, scores: [12.2, 16.2, 18.3, 20.2, 15.0, 22.9, 42.1, 21.0] },
    { system: "Google Speech to Text", open: false, scores: [14.3, 16.7, 19.4, 20.8, 18.3, 17.8, 59.9, 23.9] },
  ] as AsrRow[],
};

export const LANGUAGES = {
  columns: ["Bengali", "Gujarati", "Hindi", "Kannada", "Malayalam", "Marathi", "Odia", "Punjabi", "Sanskrit", "Tamil", "Telugu", "Urdu"],
  rows: [
    { system: "IndicWhisper", open: true, scores: [20.1, 22.8, 13.8, 18.3, 32.3, 18.2, 27.4, 20.5, 48.0, 25.3, 28.8, 19.4] },
    { system: "IndicWav2Vec", open: true, scores: [24.0, 23.4, 21.0, 22.3, 45.7, 25.0, 30.6, 21.9, 40.2, 34.4, 30.2, 25.1] },
    { system: "Azure Speech to Text", open: false, scores: [20.2, 31.6, 20.0, 26.4, 41.8, 27.4, null, null, null, 31.5, 31.4, null] },
    { system: "Google Speech to Text", open: false, scores: [26.7, 36.5, 23.9, 31.5, 47.9, 26.5, 103.6, 32.0, 104.3, 33.6, 42.4, 23.3] },
  ] as AsrRow[],
};
