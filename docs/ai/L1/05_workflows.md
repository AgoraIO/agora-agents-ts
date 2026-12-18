# Workflows

1. Locate the field in the contract and identify its owner using the [code map](03_code_map.md).
2. Run `python3 scripts/generate-v3-preview.py` after editing `src/v3/openapi.json`. Run Biome on the generated files. The session write adapter remains handwritten.
3. Exercise the [HTTP tests](../../../tests/unit/agentkit/v3.test.ts) with both saved and inline inputs. Check omission, false, zero, null, identifiers and conditional headers where relevant.
4. Update the [public guide](../../guides/v3-preview.md) and [design notes](../L2/agentkit-design-decisions.md). Run [verification](01_setup.md).

For cross-language changes run `ruby platform/check-sdks.rb` in the Fern config checkout with the SDK worktrees beside it. Missing operations and different success codes remain separate findings.
