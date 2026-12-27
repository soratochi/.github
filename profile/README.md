# そらとち（Soratochi）

日本の地理空間データを、もっと身近に、もっと使いやすく。

そらとちは、日本のオープンデータを活用したWeb GISアプリと、地理空間データを扱う開発者向けOSSを制作する個人プロジェクトです。

Soratochi is an independent project building web maps and open-source geospatial tools with Japanese open data.

- [Web GIS・地図ポータル](https://soratochi.com/)
- [開発ノート / Development notes](https://soratochi.com/notes/)

## 主要プロジェクト / Featured projects

| プロジェクト | 概要 |
| --- | --- |
| [JGeoBin](https://github.com/soratochi/jgeobin) | 日本の大字・町丁目を対象とする高速・軽量なオフラインジオコーダ。TypeScript、実行時依存ゼロ。 |
| [JRevGeoBin](https://github.com/soratochi/jrevgeobin) | 緯度経度から最寄りの町字代表点を検索するオフライン逆ジオコーダ。住所区域の包含判定ではありません。 |
| [mlit-mcp-helper](https://github.com/soratochi/mlit-mcp-helper) | 国土交通省の地理空間MCPを補助する非公式MCPサーバー。GeoJSONの軽量化、キャッシュ、自治体・メッシュの解決など。 |

## その他のOSS / Other tools

- [gsi-dem-ts](https://github.com/soratochi/gsi-dem-ts)：国土地理院の標高タイルのデコード・標高プロファイル取得。
- [static-site-preflight](https://github.com/soratochi/static-site-preflight)：静的サイトのファイル容量・ファイル数をデプロイ前に検査するCLI。

## 開発中 / In development

- [jgeocode](https://github.com/soratochi/jgeocode)：Rustによるオフライン日本住所ジオコーダ。現在は辞書形式と正引き検索の開発・検証段階。

## メンテナンス方針

- 個人による非営利プロジェクトとして、Issue・PRへの対応や機能追加はベストエフォートで行います。
- 初期開発版では、互換性に影響する変更が入る場合があります。各リポジトリのリリース情報をご確認ください。
- ソフトウェアのライセンスと利用データの規約は別に扱います。公的オープンデータの利用条件・出典表記は、各リポジトリのREADMEおよび配信元の案内をご確認ください。
- 脆弱性については、公開Issueではなく各リポジトリのSecurityタブからご報告ください。詳細は [SECURITY.md](https://github.com/soratochi/.github/blob/main/SECURITY.md) をご覧ください。
