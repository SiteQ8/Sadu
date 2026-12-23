# <img src="docs/about/mark.svg" width="36" height="36" alt="" align="center"> Sadu | سدو

<!-- film -->
![Ten seconds of Sadu: the controls on remote access are marked, and the readiness and the report follow](docs/about/flow-en.gif)

Assess your bank against the Central Bank of Kuwait’s resilience framework, control by control, through to the report.

**[Open it](https://sadu.3li.info/)** | [How it works](https://sadu.3li.info/about/en/) | [بالعربية](#بالعربية)
<!-- /film -->

A working register for the Cyber and Operational Resilience Framework of the Central Bank of Kuwait (CORF v1.0), mapped to ISO 27001, PCI DSS v4.0.1 and SWIFT CSCF v2026. It runs in the browser in Arabic and English, and comes with an MCP server.

## What it holds

The Central Bank of Kuwait issued the framework on 3 December 2025. It replaces the 2020 Cybersecurity Framework and sets three baselines for every regulated entity:

| Baseline | Domains | Sub-domains | Control areas | Controls |
|---|---|---|---|---|
| Cyber Resilience Baselines | 6 | 33 | 86 | 516 |
| Operational Resilience Baselines | 8 | 17 | 35 | 148 |
| Third-Party Risk Management Baselines | 13 | 43 | 78 | 211 |
| **Total** | **27** | **93** | **199** | **875** |

## How to use it

1. Set the state of each control: implemented, partially implemented, not implemented or not applicable. Add a note where you need one.
2. Rate the maturity of each sub-domain on the five levels CBK assesses against: Initial, Ad hoc, Baseline, Advanced, Innovative.
3. Mark each sub-domain as applicable or not in the statement of applicability, and write down why anything is left out. What is left out does not count in the score.
4. Read the result by control area, sub-domain, domain, baseline and overall, with the largest gaps listed in the report.
5. Look up any of the 199 control areas in the crosswalk to see the ISO/IEC 27001:2022 Annex A controls, PCI DSS v4.0.1 requirement groups and SWIFT CSCF v2026 controls that match it, or start from one of those and work back.
6. Export the assessment as JSON, print the report, or score the same file with the MCP server.

Everything stays in the browser. Nothing is sent anywhere.

| Crosswalk | Report |
|---|---|
| ![The crosswalk in English](media/crosswalk-en.png) | ![The readiness report in English](media/report-en.png) |

## The data

- **Structure.** Baselines, domains, sub-domains, control areas, control numbers and page numbers follow the official CBK document. The figures in its own summary tables add up to 200 control areas and 876 controls, while its body lists 199 and 875. The register follows the body.
- **Summaries, Arabic text and crosswalk.** These are our own words and analysis, not the official text and not an official mapping by CBK, PCI SSC, Swift or ISO. The page number of the official text is shown on every area.
- **SWIFT CSCF v2026** has 32 controls, 26 mandatory and 6 advisory (2.5A, 2.11A, 5.3A, 6.5A, 7.3A, 7.4A). 2.4 Back Office Data Flow Security is mandatory from this version. Status can vary by architecture type.
- **PCI DSS v4.0.1** is held as 12 requirements and 63 requirement groups, and **ISO/IEC 27001:2022** as 4 themes and 93 Annex A controls.

## The MCP server

A read-only server over stdio, with no dependencies. An assistant that supports MCP can read the register, search it, follow the crosswalk in any direction and score a saved assessment.

```json
{
  "mcpServers": {
    "sadu": {
      "command": "npx",
      "args": ["-y", "github:SiteQ8/Sadu"]
    }
  }
}
```

From a clone, run `node mcp/server.mjs`. To try it without a client, run `node mcp/server.mjs --selftest`.

| Tool | What it returns |
|---|---|
| `corf_overview` | Summary of the framework, counts, crosswalk targets and the official source |
| `corf_list_baselines` | The three baselines with counts |
| `corf_list_domains` | The 27 domains, or those of one baseline |
| `corf_list_subdomains` | The 93 sub-domains with pages and counts, by baseline or domain |
| `corf_list_areas` | Control areas with summaries, by baseline, domain or sub-domain, paged |
| `corf_get_area` | One area: summary, control numbers and pages, crosswalk references |
| `corf_search` | Areas found by words in English or Arabic, paged |
| `corf_crosswalk` | ISO, PCI and SWIFT references for one area |
| `corf_reverse_crosswalk` | From an ISO, PCI or SWIFT reference to the areas that match it, and what the other two say about them |
| `corf_list_framework` | The full ISO, PCI or SWIFT list, with mandatory status and the number of matching areas |
| `corf_readiness_report` | The score of an exported assessment: readiness, maturity, applicability, gaps |
| `corf_sources` | Sources and the provenance note |

Every tool takes `lang` (`en` or `ar`) and `response_format` (`markdown` or `json`).

## Work on it

```
npm run build       # data/src to docs/data/bundle.json, with cross-checks
npm test            # data, engine, MCP and site tests
npm run preflight   # build, guards, selftest and tests in one go
```

The site is plain HTML, CSS and JavaScript with no framework and no tracking. Colours, type and spacing are written down in [DESIGN.md](DESIGN.md), and the tests hold the stylesheet to them.

## The name

Sadu is the weaving of Kuwait's Bedouin: geometric bands of red, black and white worked on a ground loom. UNESCO lists it as intangible cultural heritage.

## Sources

- Central Bank of Kuwait, Cyber and Operational Resilience Framework v1.0: https://www.cbk.gov.kw/en/images/corf-170113_v10_tcm10-170113.pdf
- Central Bank of Kuwait: https://www.cbk.gov.kw/
- ISO/IEC 27001:2022: https://www.iso.org/standard/27001
- PCI Security Standards Council document library: https://www.pcisecuritystandards.org/document_library/
- Swift Customer Security Programme: https://www.swift.com/myswift/customer-security-programme-csp

Sadu is for learning and self-assessment. It is not affiliated with or endorsed by the Central Bank of Kuwait, PCI SSC, Swift or ISO, and it does not replace the official documents or an independent assessment.

<!-- about -->
## In my textbook

<a href="https://cyberingulf.3li.info/"><img src="docs/about/books-en.webp" width="280" align="right" alt="The two books standing side by side, the English textbook in front and the Arabic reference behind it"></a>

My textbook, [Cybersecurity in the Gulf](https://cyberingulf.3li.info/), explains the framework and its counterparts in chapter 4 and its recovery requirements in chapter 23. When the central bank issues a new version I update the register first and then check both chapters against it.

Sadu is the work of [Ali AlEnezi](https://3li.info), a senior security architect in Kuwait. [My other tools](https://github.3li.info/)

<br clear="both">

<div dir="rtl">

## بالعربية

<!-- film-ar -->
![عشر ثوان من سدو، بند الوصول عن بعد تحدد حالة ضوابطه فتتغير الجاهزية ويمتلئ التقرير](docs/about/flow.gif)

قيم بنكك على إطار المرونة السيبرانية والتشغيلية، ضابطا ضابطا حتى التقرير.

**[افتحها](https://sadu.3li.info/)** | [شرحها](https://sadu.3li.info/about/)
<!-- /film-ar -->

<a href="https://gulfcyber.3li.info/"><img src="docs/about/books-ar.webp" width="280" align="left" alt="الكتابان واقفان جنبا إلى جنب، المرجع العربي في الأمام والكتاب الإنجليزي خلفه"></a>

فصل الحوكمة في كتابي [«المرجع الخليجي الشامل في الأمن السيبراني»](https://gulfcyber.3li.info/) يشرح الإطار وما يقابله، وفصل استمرارية الأعمال يشرح متطلبات التعافي، وحين يصدر البنك نسخة جديدة أحدث السجل أولا ثم أراجع عليه الفصلين.

سدو من عمل [علي العنزي](https://3li.info)، وهو مهندس وقيادي في أمن المعلومات في الكويت، و[هذه بقية أدواتي](https://github.3li.info/ar/).

<br clear="both">

</div>
<!-- /about -->

## License

MIT. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
