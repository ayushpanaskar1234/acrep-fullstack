CREATE INDEX IF NOT EXISTS idx_res_cat ON acrep.resources(category_id);
CREATE INDEX IF NOT EXISTS idx_res_geo ON acrep.resources(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_res_owner ON acrep.resources(owner_id);
CREATE INDEX IF NOT EXISTS idx_book_slot ON acrep.bookings(resource_id, status, start_at, end_at);
CREATE INDEX IF NOT EXISTS idx_book_borrower ON acrep.bookings(borrower_id);
CREATE INDEX IF NOT EXISTS idx_pay_booking ON acrep.payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_rev_res ON acrep.reviews(resource_id);
CREATE INDEX IF NOT EXISTS idx_notif_user ON acrep.notifications(user_id, is_read);
