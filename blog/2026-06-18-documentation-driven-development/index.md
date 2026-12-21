---
slug: documentation-driven-development
title: "Documentation-driven development: write the docs before you ship"
authors: [ivan]
tags: [technical-writing, devrel]
description: "A sketch of an API that changed before its release, and two small tests that run a docs page's code sample from its own file and check the defaults the page states."
image: ./figures/hero.png
---

![The title Docs-driven development beside a drawing of a docs page, numbered one, whose example leads to a code block, numbered two.](figures/hero.png)

When the docs are written after the release, the API can't change any more, so the page can only describe it. Every awkward step on that page is then a step that each new user repeats. I'd turn the order around: draft the **first-day page**, the one a new user follows to get a first result, before the API is final, and run every example on it in [CI](https://en.wikipedia.org/wiki/Continuous_integration).

Writing that page first is called **documentation-driven development**. Below is the story of an API sketch at [Weaviate](https://weaviate.io/?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=documentation-driven-development&utm_content=body-weaviate-home) that changed before the API shipped, and then we build two small tests that keep a docs page true after the release.

<!-- truncate -->

Here's the whole loop:

![Draft the page, feel the friction, fix the API and run the examples, with an arrow from the last step back to the first.](figures/loop.png)

## An API sketch that repeated itself

Weaviate has a built-in [Model Context Protocol (MCP) server](https://docs.weaviate.io/weaviate/configuration/mcp-server?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=documentation-driven-development&utm_content=body-mcp-server). It gives an AI assistant a few tools for working with the database, and one of them is for search.

The plan in our heads had three search tools: one for [vector search](https://docs.weaviate.io/weaviate/concepts/search/vector-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=documentation-driven-development&utm_content=body-vector-search), one for [keyword search](https://docs.weaviate.io/weaviate/concepts/search/keyword-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=documentation-driven-development&utm_content=body-keyword-search) and one for [hybrid search](https://docs.weaviate.io/weaviate/concepts/search/hybrid-search?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=documentation-driven-development&utm_content=body-hybrid-concept), which combines the two. Then we sketched the API, and the sketch repeated the same arguments in three tool calls for no gain. That repetition was the friction.

You can still see the overlap in the tool that exists today, `weaviate-query-hybrid`. It takes ten arguments, and seven of them would apply to any of the three searches:

- `query` and `limit`
- `collection_name` and `tenant_name`
- `return_properties` and `return_metadata`
- `filters`

So we settled on the hybrid tool alone. Its [`alpha`](https://docs.weaviate.io/weaviate/search/hybrid?utm_source=g-despot.github.io&utm_medium=g-despot_blog&utm_campaign=documentation-driven-development&utm_content=body-alpha#balance-keyword-and-vector-search) argument covers the other two searches: an `alpha` of `0` runs the keyword search alone, and an `alpha` of `1` runs the vector search alone. One tool was better for both of its readers: the person who reads the docs page and the model that has to pick a tool. The cost is that a caller who wants keyword search alone has to know to set `alpha` to `0`.

## Keeping the sample in a file that a test can run

Once the API is out, the page has to stay true, and nobody rereads a docs page after every commit. So let's make the build do it.

The public [Weaviate docs repo](https://github.com/weaviate/docs) shows one way. Most of its code samples live in complete scripts under `_includes/code/`, and a test suite runs the scripts. A page imports a script as text and shows only the region between two marker comments. Here's how the hybrid search page does it, with its indentation trimmed and the lines in between left out:

```jsx
import PyCode from '!!raw-loader!/\_includes/code/howto/search.hybrid.py';
[...]
<FilteredTextBlock
  text={PyCode}
  startMarker="# NamedVectorHybridPython"
  endMarker="# END NamedVectorHybridPython"
  language="python"
/>
```

In the script, an assertion on the response sits just below the end marker. The test runs it and the page never shows it.

Those samples need a running database. Our demo copies the setup at small size and searches five titles, so don't expect much of a product. Here's `search.py`, the code we're documenting:

```python
TITLES = [
    "Vector search in five minutes",
    "Keyword search and BM25",
    "How vector search uses a vector index",
    "Hybrid search explained",
    "Filters for vector search",
]


def search(query, limit=3):
    """Return the titles that contain the query, best match first."""
    hits = [title for title in TITLES if query in title.lower()]
    hits.sort(key=lambda title: title.lower().count(query), reverse=True)
    return hits[:limit]
```

The sample lives in its own file, `samples/first_search.py`. One marker comment opens the part that the page shows and another one closes it:

```python
# FirstSearch
from search import search

results = search("vector", limit=2)
print(results)
# END FirstSearch

# Test
assert results[0] == "How vector search uses a vector index"
```

The page, `docs/search.md`, holds no code. It names the file and the region:

```markdown
# Search the titles

`search` returns the titles that contain your query, with the best match first:

@include samples/first_search.py FirstSearch

The first result is `How vector search uses a vector index`, because it holds the query twice.

`limit` defaults to `3`.
```

We have no MDX build here, so the `@include` line stands in for the import and the component. To see the finished page, run `python render.py`, which prints it with the region in a Python block:

````python
from pathlib import Path

HERE = Path(__file__).parent


def region(path, name):
    code = (HERE / path).read_text()
    shown = code.split(f"# {name}\n")[1]
    return shown.split(f"# END {name}")[0]


for line in (HERE / "docs" / "search.md").read_text().splitlines():
    if line.startswith("@include "):
        line = "```python\n" + region(*line.split()[1:]) + "```"
    print(line)
````

And this is `test_docs.py`, with two tests in 26 lines:

```python
import inspect
import re
import runpy
from pathlib import Path

from search import search

HERE = Path(__file__).parent


def test_every_sample_runs():
    samples = sorted((HERE / "samples").glob("*.py"))
    assert samples, "there is no sample to run"
    for sample in samples:
        runpy.run_path(str(sample))


def test_the_defaults_on_the_page_match_the_code():
    page = (HERE / "docs" / "search.md").read_text()
    stated = re.findall(r"`(\w+)` defaults to `(\w+)`", page)
    assert stated, "the page states no default"
    parameters = inspect.signature(search).parameters
    for name, value in stated:
        assert name in parameters, f"the code has no parameter `{name}`"
        default = str(parameters[name].default)
        assert default == value, f"page says {value}, code says {default}"
```

The first test runs every script in `samples/` from top to bottom, the assertion included. It fails when the folder holds no script, because a test that passes on zero samples proves nothing. The second test has to wait for the next section.

I ran everything with Python 3.14.3 and [pytest](https://docs.pytest.org/en/stable/) 9.2.0. The command is `pytest test_docs.py -v`, typed in the folder that holds `search.py`. On the files above, both tests pass. Here's the output, without the header that pytest prints first:

```text
test_docs.py::test_every_sample_runs PASSED                              [ 50%]
test_docs.py::test_the_defaults_on_the_page_match_the_code PASSED        [100%]

============================== 2 passed in 0.01s ===============================
```

Now, rename the parameter `limit` to `top_k` in `search.py` and leave the sample and the page alone. This is what pytest prints then, with more cuts wherever you see `[...]`:

```text
test_docs.py::test_every_sample_runs FAILED                              [ 50%]
test_docs.py::test_the_defaults_on_the_page_match_the_code FAILED        [100%]
[...]
>   results = search("vector", limit=2)
              ^^^^^^^^^^^^^^^^^^^^^^^^^
E   TypeError: search() got an unexpected keyword argument 'limit'

samples/first_search.py:4: TypeError
[...]
E           AssertionError: the code has no parameter `limit`
[...]
============================== 2 failed in 0.03s ===============================
```

The error names the stale parameter and the line of the sample, so you know what to fix before you open the code. The second test fails too, because the sentence about the default also says `limit`.

## Prose goes stale too

A sample that runs says nothing about the sentences around it. The page states that `limit` defaults to `3`, and the sample never uses that default. Prose lives on the page, so the second test reads the page. It finds every sentence of the form "`name` defaults to `value`" and compares it with the signature of `search`.

To try it, I changed `limit` to `top_k` in the sample and in that sentence, and then changed the default in the code from `3` to `5`. The sample still runs, and the second test fails:

```text
test_docs.py::test_every_sample_runs PASSED                              [ 50%]
test_docs.py::test_the_defaults_on_the_page_match_the_code FAILED        [100%]
[...]
E           AssertionError: page says 3, code says 5
[...]
========================= 1 failed, 1 passed in 0.02s ==========================
```

We ran into this for real with the MCP search tool. Its default `alpha` went from `0.5` to `0.75` in the code, and the docs page kept saying `0.5` for about two weeks more.

A test like this one only finds the wording it was written for. Pick one way to state a default and keep to it on every page.

## What a passing check doesn't prove

A sample can run without an error and still return the wrong thing. To show it, I put the default back to `3` and took the sorting out of `search`, so the best match no longer comes first. The assertion below the end marker catches it:

```text
test_docs.py::test_every_sample_runs FAILED                              [ 50%]
test_docs.py::test_the_defaults_on_the_page_match_the_code PASSED        [100%]
[...]
>   assert results[0] == "How vector search uses a vector index"
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
E   AssertionError

samples/first_search.py:9: AssertionError
----------------------------- Captured stdout call -----------------------------
['Vector search in five minutes', 'How vector search uses a vector index']
[...]
========================= 1 failed, 1 passed in 0.02s ==========================
```

The page says that the first result is `How vector search uses a vector index`, and the code now returns `Vector search in five minutes` first. Then I deleted the assertion and ran the tests once more. Both passed, and the sample still returned the same wrong list.

That's the reason for putting the assertion below the end marker. The test runs it on every build, and the reader of the page never sees it.

Even with assertions, the tests check only what you tell them to check. A default stated in other words gets past them, and so does an explanation that's wrong. Somebody still has to read the page.

## How to start

You can try this on your next feature, with no change to the rest of your process:

1. Draft the first-day page before the API is final.
2. Change the API where the page was hard to write.
3. Run every sample on each build.
4. Check the defaults that the page states against the code.

A sketch with three search tools became one tool with an `alpha` argument, because the sketch repeated itself. Two tests then caught a renamed parameter and a changed default, and an assertion that no reader sees caught a wrong result. None of them can tell whether the page explains its API well, and that's what the first two steps are for.

How does your team keep its docs and its code in step? I'd like to hear what works for you and what hasn't, so tell me in the [Weaviate forum](https://forum.weaviate.io).
