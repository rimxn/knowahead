#!/bin/sh
# Pre-load popular topics into the CDN cache. Run after every deploy (a deploy clears the cache).
U=${1:-https://knowahead-two.vercel.app}
for t in "retrieval augmented generation" "python programming" "kubernetes" "machine learning" "react"; do
  e=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$t")
  for g in basics practical research; do
    for s in guides github rss hn arxiv crossref; do curl -s -o /dev/null "$U/api/search?q=$e&goal=$g&sources=$s" & done
    for try in 1 2 3; do c=$(curl -s -o /dev/null -w "%{http_code}" "$U/api/path?q=$e&goal=$g"); [ "$c" = 200 ] && break; sleep 5; done
    wait; echo "$t/$g $c"; sleep 3
  done
done
