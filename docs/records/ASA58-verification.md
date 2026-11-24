# ASA-58 検証記録

2026-11-05。My Phrasesの行メニューが下端で見切れる不具合を修正。

## 原因と変更

旧実装は表のセル内にposition:absolute / top:100%で常に下へ開いていた。下端・固定ナビ・viewportの空き判定がなく、ナビより低いz-indexでもあった。

- MyPhrases.tsxから行メニューをRowActions.tsxへ分離。React Portalでbody直下へ描画し、親のoverflowに切られないようにした。
- menuPlacement.tsで左右8pxの余白を保ち、下に収まらない場合は上へ配置。両側とも不足すれば広い側を使い、maxHeightと内部スクロールで制限。
- 下部ナビの上端を利用可能領域の下端にする。VisualViewportの幅・高さ・offsetを利用し、スクロール・resize・VisualViewport変化・ResizeObserverで追従。トリガーが表示領域外へ出たら閉じる。
- 外側クリックとフォーカス移動で閉じ、Escでトリガーへフォーカスを戻す。開いた直後と削除確認への切替で先頭操作へフォーカス。上下矢印・Home・End対応、通常のTab操作を維持。
- ブラックテーマ・既存の詳細/練習/編集/削除確認を維持。Supabase・AI処理・依存パッケージは変更なし。

## 検証

- フロントエンド/DBテスト158件成功（位置計算の先頭・中央・末尾、短い高さ、viewport offset、狭幅を含む）。build、lint、公開アセット秘密情報検査成功。
- Windows上のブラウザでモック30行を使い最下行から編集できることを確認。1280x720でメニューtop392.55/bottom570.55、トリガーtop574.55、ナビtop659で上に開く。
- 幅320px、高さ568pxで先頭/中央/末尾を確認。末尾メニューleft115.5/right295.5/top226.42/bottom404.42、ナビtop492で全項目表示。
- スクロール後の中央行でmenu.top=anchor.bottom+4を確認。画面外移動で閉じる。外側クリック、Escのフォーカス復帰、矢印/End、モック削除と確認操作成功。
- screenshot: frontend/asa58-mobile-menu.png（ローカル検証画像、Git管理対象外）。
- iPhone Safari実機と公開サイトのデプロイ完了は未確認。既存の500kBチャンク警告は残る。
