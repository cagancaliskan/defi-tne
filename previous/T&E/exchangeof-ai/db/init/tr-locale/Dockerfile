# Debian Postgres 17 with the glibc locale tr_TR.UTF-8 compiled in (debt register #15,
# docs/adr/0002-deviations.md). The stock postgres:17-alpine image has no glibc locales, so
# `SET lc_numeric = 'tr_TR.UTF-8'` fails there; the Debian image ships `localedef` and the
# locale sources, and nothing else is changed. Used ONLY by the `tr-locale` compose profile
# (a throwaway database on 127.0.0.1:5434) and the `db-tr-locale` CI job, to prove that
# NUMERIC text I/O does not follow the session's lc_numeric (tests/db/numeric-locale.test.ts).
# The development database stays on postgres:17-alpine.
FROM postgres:17

RUN localedef -i tr_TR -c -f UTF-8 -A /usr/share/locale/locale.alias tr_TR.UTF-8

# initdb takes its LC_* from the environment unless told otherwise; the cluster is created
# in tr_TR.UTF-8 so a column default, a to_char() and a SHOW all see the Turkish numerics.
ENV LANG=tr_TR.UTF-8
