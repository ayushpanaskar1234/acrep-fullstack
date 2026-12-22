INSERT INTO acrep.categories (name) VALUES
  ('EV Chargers'), ('Parking'), ('Power Tools'), ('Washing Machines'),
  ('Printers'), ('Solar Energy'), ('Other')
ON CONFLICT (name) DO NOTHING;
