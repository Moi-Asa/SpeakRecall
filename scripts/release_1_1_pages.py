"""Updates the public pages for the 1.1.0 release: Pro in the terms and privacy, the new Free limits on the
about page, and a new page for the Specified Commercial Transactions Act (特定商取引法).

Run on release day, after the SQL 20261203_free_limits.sql is applied:
  python scripts/release_1_1_pages.py --date 2026年12月10日 --seller "氏名"
The seller's name is given on the command line, so it stays out of the repository until release.
--out writes the pages into another folder to look at them first. Texts approved on 2026-12-03 (docs/business/IAP_LEGAL_DRAFT.md).
"""
import argparse
import html
from pathlib import Path

PUBLIC = Path(__file__).resolve().parents[1] / 'frontend' / 'public'
CONTACT = 'speakrecall@gmail.com'

PRO_ARTICLE = '''<h2>3の2. SpeakRecall Pro</h2>
<p>1. Proは、Appleの自動更新サブスクリプションです。月額900円（税込）と年額9,000円（税込）の2種類があり、iOS版のアプリから購入できます。料金は購入画面に表示する金額です。</p>
<p>2. 支払いは、購入を確定したときにApple IDに請求されます。期間が終わる24時間前までに自動更新を止めない限り、同じ期間・同じ料金で自動的に更新され、更新の24時間前から請求されます。</p>
<p>3. 自動更新は、iPhoneの「設定」→自分の名前→「サブスクリプション」からいつでも止められます。止めた後も、支払い済みの期間が終わるまではProを使えます。期間の途中で止めても、日割りでの返金はありません。</p>
<p>4. 返金は、Appleの定める方法でAppleに申し込んでください。運営者は返金を直接行えません。Appleが返金した場合、そのProは終わります。</p>
<p>5. Proは、購入したSpeakRecallアカウントで使えます。同じアカウントでログインすれば、Web版でもProの回数が使えます。ほかのアカウントへは移せません。</p>
<p>6. Proで増える回数は、購入画面とアプリに表示します。サービス全体の利用が多いときでも、Proの回数は無料プランの全体の上限で止まりません。ただし、AIの提供元の障害などで一時的に使えないことがあります。</p>
<p>7. 料金や内容を変える場合は、事前にアプリや公開ページで案内します。料金の値上げは、Appleの手続きに従って利用者の同意を得てから適用されます。</p>
<p>8. アカウントを削除しても、Appleのサブスクリプションは自動では止まりません。削除の前に、iPhoneの設定で自動更新を止めてください。</p>
'''

PRIVACY_PURCHASE = '<p>Proを購入すると、Appleが署名した購入の情報のうち、取引の番号、商品（月額・年額）、有効期限、自動更新の有無、状態（有効・期限切れ・返金など）を保存します。購入のとき、Appleの購入情報とSpeakRecallのアカウントを結びつけるため、アカウントのID（ランダムな番号）をAppleに渡します。カード番号などの支払い情報は運営者に届かず、保存もしません。更新・解約・返金の知らせはAppleからサーバーへ直接届きます。</p>'
PRIVACY_DELETION = '<p>アカウントを削除しても、購入の記録（取引の番号・商品・期限・状態）は、利用者と結びつかない形で残ります。Appleでの返金や更新の知らせを正しく扱うためです。Appleのサブスクリプションは自動では止まらないため、削除の前にiPhoneの設定で自動更新を止めてください。</p>'

FAQ_OLD = 'AIでのカード作成は月15枚、iOS版の音声評価は1日10回までです。手動登録と復習は、この回数に含まれません。全体の利用が多いときは、AIの受付を一時的に止めることがあります。回数は変わることがあり、今の残りはアプリで確認できます。有料プランを用意する場合は、料金と条件を事前に案内します。'
FAQ_NEW = 'AIでのカード作成は月5枚、iOS版の音声評価は1日3回までです。登録から7日間は、月15枚・1日10回まで使えます。手動登録と復習は、この回数に含まれません。全体の利用が多いときは、無料プランのAIの受付を一時的に止めることがあります。回数は変わることがあり、今の残りはアプリで確認できます。もっと使いたい方には、有料の「SpeakRecall Pro」（月額900円・年額9,000円、iOS版で購入）があり、AIでのカード作成は月200枚、音声評価は1日50回まで使えます。'


def tokushoho(seller, date):
    name = html.escape(seller)
    rows = [
        ('販売事業者', name), ('運営責任者', name),
        ('所在地', '請求があった場合、遅滞なく開示します'), ('電話番号', '請求があった場合、遅滞なく開示します'),
        ('メールアドレス', f'<a href="mailto:{CONTACT}">{CONTACT}</a>'),
        ('販売価格', 'SpeakRecall Pro 月額900円（税込）、年額9,000円（税込）'),
        ('商品代金以外の必要料金', 'インターネット接続の通信料（利用者の負担）'),
        ('支払方法', 'Appleのアプリ内課金（Apple IDに登録した支払い方法）'),
        ('支払時期', '購入を確定したとき。以後は各期間の更新時'),
        ('提供時期', '購入の確認後、すぐに利用できます'),
        ('解約・返品', 'iPhoneの設定の「サブスクリプション」から自動更新を止められます。支払い済みの期間の返金は、Appleの定める方法でAppleに申し込んでください'),
        ('動作環境', 'iOS版：iPhone（対応するiOSはApp Storeに表示）。Web版：最新のSafari・Chrome'),
    ]
    body = ''.join(f'<tr><th scope="row">{k}</th><td>{v}</td></tr>' for k, v in rows)
    return ('<!doctype html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            '<title>特定商取引法に基づく表記 | SpeakRecall</title><meta name="description" content="SpeakRecall Proの販売事業者、価格、支払い、解約について。">'
            '<link rel="stylesheet" href="/about/style.css"><link rel="icon" href="/favicon.png" type="image/png" sizes="64x64"><link rel="apple-touch-icon" href="/apple-touch-icon.png">'
            '<link rel="canonical" href="https://speakrecall.onrender.com/about/tokushoho.html"></head><body>'
            '<header class="site-header wrap"><a class="brand" href="/about.html">SpeakRecall.</a><a href="/">アプリを開く</a></header>'
            f'<main class="wrap policy"><h1>特定商取引法に基づく表記</h1><p>最終更新日：{html.escape(date)}</p>'
            f'<table class="facts">{body}</table>'
            '<p><a href="/about/terms.html">利用規約</a> · <a href="/about/privacy.html">プライバシーについて</a></p></main></body></html>\n')


def replace_once(text, old, new, where):
    if text.count(old) != 1:
        raise SystemExit(f'{where}: expected the text once, found {text.count(old)}: {old[:40]}')
    return text.replace(old, new)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--date', required=True, help='施行日。例: 2026年12月10日')
    parser.add_argument('--seller', required=True, help='販売事業者・運営責任者の氏名')
    parser.add_argument('--out', default=str(PUBLIC), help='書き出す先（既定は frontend/public）')
    args = parser.parse_args()
    out = Path(args.out)
    (out / 'about').mkdir(parents=True, exist_ok=True)

    terms = (PUBLIC / 'about' / 'terms.html').read_text(encoding='utf-8')
    terms = replace_once(terms, '最終更新日・施行日：2026年11月25日', f'最終更新日・施行日：{args.date}', 'terms date')
    terms = replace_once(terms, '現在、商品の購入、課金契約の作成、支払いはありません。有料サービスを提供する場合は、その料金と条件を事前に案内します。',
                         'AIでのカード作成と音声評価の回数を増やす有料プラン「SpeakRecall Pro」を、iOS版のApp内課金で提供します。内容と料金は第3条の2のとおりです。', 'terms article 3')
    terms = replace_once(terms, '<h2>4. ChatGPTとの連携</h2>', PRO_ARTICLE + '<h2>4. ChatGPTとの連携</h2>', 'terms article 3-2')
    terms = replace_once(terms, '<p><a href="/about/privacy.html">プライバシーについて</a></p></main>',
                         '<p><a href="/about/privacy.html">プライバシーについて</a> · <a href="/about/tokushoho.html">特定商取引法に基づく表記</a></p></main>', 'terms links')

    privacy = (PUBLIC / 'about' / 'privacy.html').read_text(encoding='utf-8')
    privacy = replace_once(privacy, '<h2>AI生成・音声入力と評価</h2>', PRIVACY_PURCHASE + '<h2>AI生成・音声入力と評価</h2>', 'privacy purchase')
    privacy = replace_once(privacy, '<h2>お問い合わせ</h2>', PRIVACY_DELETION + '<h2>お問い合わせ</h2>', 'privacy deletion')

    about = (PUBLIC / 'about.html').read_text(encoding='utf-8')
    about = replace_once(about, FAQ_OLD, FAQ_NEW, 'about FAQ')
    about = replace_once(about, '<a href="/about/terms.html">Terms</a>', '<a href="/about/terms.html">Terms</a><a href="/about/tokushoho.html">特定商取引法</a>', 'about footer')

    home_path = PUBLIC.parent / 'index.html'
    home = home_path.read_text(encoding='utf-8')
    home = replace_once(home, '<!-- release-1.1:pricing --><p>無料で使えます。</p>',
                        '<p>無料で使えます。もっと使いたい方には「SpeakRecall Pro」（月額900円・年額9,000円、iPhone版で購入）があります。</p>', 'home pricing')

    (out / 'about' / 'terms.html').write_text(terms, encoding='utf-8')
    (out / 'about' / 'privacy.html').write_text(privacy, encoding='utf-8')
    (out / 'about' / 'tokushoho.html').write_text(tokushoho(args.seller, args.date), encoding='utf-8')
    (out / 'about.html').write_text(about, encoding='utf-8')
    # The home page lives outside public/ (Vite's index.html); with --out it is written next to the others.
    (home_path if out == PUBLIC else out / 'index.html').write_text(home, encoding='utf-8')
    print('written:', out)


if __name__ == '__main__':
    main()
