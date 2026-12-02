/**
 * The 169 starting-hand classes from strongest to weakest, ranked by all-in
 * equity against one random hand (Monte Carlo, 12,000 deals per class with a
 * shared deal sequence so neighbours are compared on the same boards).
 * Generated once; regenerate rather than editing by hand.
 */
export const PREFLOP_EQUITY_ORDER: string[] = `
AA KK QQ JJ TT 99 88 AKs 77 AQs AJs AKo AQo ATs 66 AJo KQs A9s ATo KJs A8s KQo KTs A7s A9o 55 KJo QJs A8o K9s A6s A5s
KTo QTs A7o A4s QJo JTs K8s Q9s A3s K9o K7s QTo A6o 44 A5o A2s Q8s K6s J9s A4o JTo K8o Q9o A3o K7o K5s Q7s J8s A2o K4s
Q6s T9s Q8o 33 K6o J9o J7s K3s T8s Q5s K5o K2s Q7o J8o Q4s T9o Q6o K4o J6s Q3s 98s J7o K3o T7s Q2s 22 J5s T8o Q5o K2o
97s J4s Q4o J6o T6s J3s 87s Q3o 98o T7o 96s Q2o J5o J2s J4o 97o 86s T5s T4s T6o J3o 76s 87o 95s T3s 96o T2s J2o 85s 94s
T5o 86o T4o 75s 93s 65s 95o 92s 76o 84s T3o 74s 54s T2o 64s 94o 85o 83s 75o 82s 93o 65o 73s 92o 53s 63s 84o 74o 64o 72s
43s 62s 54o 52s 83o 82o 42s 73o 63o 53o 32s 72o 43o 62o 52o 42o 32o
`.trim().split(/\s+/);
