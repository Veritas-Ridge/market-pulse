-- Stock splits as a transaction type.
-- split_ratio = new shares per old share (10-for-1 = 10, 1-for-5 reverse = 0.2).
-- Apply via Supabase SQL Editor before recording a split. Existing rows are untouched.

alter table public.transactions
  add column if not exists split_ratio numeric;

alter table public.transactions
  drop constraint if exists transactions_transaction_type_check;
alter table public.transactions
  add constraint transactions_transaction_type_check
  check (transaction_type in ('buy', 'sell', 'dividend', 'split'));

alter table public.transactions
  drop constraint if exists transactions_split_ratio_check;
alter table public.transactions
  add constraint transactions_split_ratio_check
  check (transaction_type <> 'split' or (split_ratio is not null and split_ratio > 0));
