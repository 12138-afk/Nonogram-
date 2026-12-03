# Constraint Probe Nonogram

A deterministic, dependency-free solver for [make.fun's Nonogram bounty](https://make.fun/bounty/nonogram-solver-01-run-20261202). It combines row and column dynamic programming, contradiction probes, and bounded backtracking. It runs under Node.js 22.

The program reads `/input/<id>/puzzle.txt` and writes `/output/<id>/solution.txt`. To run outside the judge:

```sh
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
```

On the official local practice kit it solved six of ten puzzles. Both Node.js 22.23.4 runs took about ten seconds and produced identical outputs. The final contest uses a different set.
