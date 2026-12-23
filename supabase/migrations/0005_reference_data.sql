-- Categories, featured vibes, interests. Real product data, not demo content.

insert into public.vibe_categories (slug, name, color1, color2, sort) values
  ('social', 'Social', '#ff4f79', '#ff8a5b', 0),
  ('ideas', 'Business & ideas', '#4f7cff', '#1fb6a6', 5),
  ('travel', 'Travel', '#2bb3d9', '#3b5bdb', 6);

update public.vibe_categories c set name = v.name, emoji = v.emoji, color1 = v.c1, color2 = v.c2, sort = v.sort
from (values
  ('social', 'Social', '👋', '#ff4f79', '#ff8a5b', 1),
  ('food-drink', 'Coffee & food', '☕', '#d98b4f', '#8c4a2f', 2),
  ('adventure', 'Adventure', '🧭', '#ffae3d', '#f0533c', 3),
  ('night-out', 'Night out', '🪩', '#ff7a3d', '#ff3f8e', 4),
  ('ideas', 'Business & ideas', '💡', '#4f7cff', '#1fb6a6', 5),
  ('wellness', 'Fitness & wellness', '💪', '#34c98e', '#127a6b', 6),
  ('deep-talk', 'Deep talk', '🌙', '#7b6bff', '#2d2a8f', 7),
  ('learn-create', 'Learn & create', '🎨', '#f07cc4', '#8b3fd1', 8),
  ('play', 'Play', '🎮', '#8f6bff', '#d6409f', 9),
  ('travel', 'Travel', '✈️', '#2bb3d9', '#3b5bdb', 10),
  ('chill', 'Chill', '🛋️', '#6fa8ff', '#5b4bb7', 11),
  ('romance', 'Romance', '🌹', '#ff3d6e', '#7a1035', 99)) as v (slug, name, emoji, c1, c2, sort)
where c.slug = v.slug;
-- Dating is a possible later feature. The category stays in the database, switched off.
update public.vibe_categories set is_active = false where slug = 'romance';

update public.vibe_presets set category = 'deep-talk' where name = 'Wine & deep talk';
update public.vibe_presets set category = 'food-drink', name = 'Slow coffee' where name = 'Slow coffee date';
update public.vibe_presets set is_active = false where category = 'romance';

insert into public.vibe_presets (name, category, color1, color2, is_official, is_featured, emoji, sort)
select v.name, v.category, c.color1, c.color2, true, true, v.emoji, v.sort from (values
  ('Feeling social', 'social', '👋', 1),
  ('Coffee & conversation', 'food-drink', '☕', 2),
  ('Want to explore', 'adventure', '🧭', 3),
  ('Let''s go out', 'night-out', '🪩', 4),
  ('Making new friends', 'social', '🤝', 5),
  ('Fitness & workout', 'wellness', '💪', 6),
  ('Startup & business ideas', 'ideas', '💡', 7),
  ('Deep conversations', 'deep-talk', '🌙', 8),
  ('Music & nightlife', 'night-out', '🎶', 9),
  ('Gaming', 'play', '🎮', 10),
  ('Travel talk & trips', 'travel', '✈️', 11),
  ('Creative energy', 'learn-create', '🎨', 12)) as v (name, category, emoji, sort)
join public.vibe_categories c on c.slug = v.category;
update public.vibe_presets set is_featured = true, sort = 13, emoji = '🌱' where name = 'Learn something new';
update public.vibe_presets set is_featured = true, sort = 14, emoji = '⚡' where name = 'Spontaneous adventure';
insert into public.vibe_presets (name, category, color1, color2, is_official, emoji)
select v.name, v.category, c.color1, c.color2, true, v.emoji from (values
  ('Evening walk', 'wellness', '🚶'), ('Gym buddy', 'wellness', '🏋️'), ('Try a new cafe', 'food-drink', '🥐'), ('Dinner with new people', 'food-drink', '🍝'),
  ('Co-working', 'ideas', '💻'), ('Find a co-founder', 'ideas', '🚀'), ('Tech talk', 'ideas', '🛠️'), ('New in town', 'social', '📍'),
  ('Weekend trip', 'travel', '🧳'), ('Show me your city', 'travel', '🗺️'), ('Movie night', 'chill', '🍿')) as v (name, category, emoji)
join public.vibe_categories c on c.slug = v.category;
update public.vibe_presets p set color1 = c.color1, color2 = c.color2 from public.vibe_categories c where c.slug = p.category and p.is_official;

insert into public.vibe_category_relations (category, related, weight)
select a, b, w from (values
  ('social', 'food-drink', 0.50), ('social', 'night-out', 0.50), ('social', 'play', 0.40), ('social', 'adventure', 0.40), ('social', 'travel', 0.35),
  ('food-drink', 'deep-talk', 0.45), ('food-drink', 'chill', 0.40), ('food-drink', 'night-out', 0.35), ('food-drink', 'ideas', 0.30),
  ('adventure', 'travel', 0.60), ('adventure', 'wellness', 0.45), ('ideas', 'learn-create', 0.45), ('ideas', 'deep-talk', 0.35),
  ('deep-talk', 'chill', 0.45), ('learn-create', 'deep-talk', 0.30), ('learn-create', 'travel', 0.25), ('chill', 'play', 0.40), ('chill', 'wellness', 0.30)) as r (a, b, w)
union all
select b, a, w from (values
  ('social', 'food-drink', 0.50), ('social', 'night-out', 0.50), ('social', 'play', 0.40), ('social', 'adventure', 0.40), ('social', 'travel', 0.35),
  ('food-drink', 'deep-talk', 0.45), ('food-drink', 'chill', 0.40), ('food-drink', 'night-out', 0.35), ('food-drink', 'ideas', 0.30),
  ('adventure', 'travel', 0.60), ('adventure', 'wellness', 0.45), ('ideas', 'learn-create', 0.45), ('ideas', 'deep-talk', 0.35),
  ('deep-talk', 'chill', 0.45), ('learn-create', 'deep-talk', 0.30), ('learn-create', 'travel', 0.25), ('chill', 'play', 0.40), ('chill', 'wellness', 0.30)) as r (a, b, w);

insert into public.interests (slug, name, emoji, category, sort) values
  ('coffee', 'Coffee', '☕', 'food-drink', 1), ('cooking', 'Cooking', '🍳', 'food-drink', 2), ('street-food', 'Street food', '🌮', 'food-drink', 3), ('wine', 'Wine', '🍷', 'food-drink', 4),
  ('live-music', 'Live music', '🎸', 'night-out', 5), ('dancing', 'Dancing', '💃', 'night-out', 6), ('comedy', 'Comedy', '🎤', 'night-out', 7), ('electronic', 'Electronic music', '🎧', 'night-out', 8),
  ('hiking', 'Hiking', '🥾', 'adventure', 9), ('climbing', 'Climbing', '🧗', 'adventure', 10), ('cycling', 'Cycling', '🚲', 'adventure', 11), ('nature', 'Nature', '🌿', 'adventure', 12),
  ('running', 'Running', '🏃', 'wellness', 13), ('gym', 'Gym', '🏋️', 'wellness', 14), ('yoga', 'Yoga', '🧘', 'wellness', 15), ('walking', 'Walking', '🚶', 'wellness', 16),
  ('startups', 'Startups', '🚀', 'ideas', 17), ('technology', 'Technology', '💻', 'ideas', 18), ('investing', 'Investing', '📈', 'ideas', 19), ('marketing', 'Marketing', '📣', 'ideas', 20),
  ('philosophy', 'Philosophy', '🤔', 'deep-talk', 21), ('psychology', 'Psychology', '🧠', 'deep-talk', 22), ('books', 'Books', '📚', 'deep-talk', 23),
  ('art', 'Art', '🎨', 'learn-create', 24), ('photography', 'Photography', '📷', 'learn-create', 25), ('writing', 'Writing', '✍️', 'learn-create', 26), ('languages', 'Languages', '🗣️', 'learn-create', 27), ('design', 'Design', '✏️', 'learn-create', 28),
  ('video-games', 'Video games', '🎮', 'play', 29), ('board-games', 'Board games', '🎲', 'play', 30), ('football', 'Football', '⚽', 'play', 31),
  ('backpacking', 'Backpacking', '🎒', 'travel', 32), ('city-breaks', 'City breaks', '🏙️', 'travel', 33), ('road-trips', 'Road trips', '🚐', 'travel', 34),
  ('films', 'Films', '🎬', 'chill', 35), ('stargazing', 'Stargazing', '🌌', 'chill', 36), ('meeting-people', 'Meeting new people', '👋', 'social', 37), ('volunteering', 'Volunteering', '🤝', 'social', 38);
