# 一度きりの検証・計測スクリプト

特定の作業（`ASA番号`）や比較のために書いたスクリプト。普段の開発では使わない。
結果は `docs/records/` の同じ番号の記録にある。

- 多くは OpenAI API を呼ぶので、実行すると料金がかかる。
- 2026-12-15に `scripts/` から移した。リポジトリのルートからの相対位置は直してあるが、移したあとに動かして確かめてはいない。
- 普段使うものは `scripts/` に残している（`check.mjs`、`prepare_github.py`、`generate_design_css.mjs`、`pricing_model.mjs` など）。
