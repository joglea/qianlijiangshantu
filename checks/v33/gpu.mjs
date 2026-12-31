// Optional timer queries, separate from the interaction-only benchmark.
process.env.MEASURE_GPU = "1";
await import("./bench.mjs");
