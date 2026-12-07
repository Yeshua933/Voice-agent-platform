CREATE TABLE "knowledge_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"industry" text NOT NULL,
	"language" text NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"kind" text,
	"sort" integer DEFAULT 100 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"updated_by" text DEFAULT 'seed' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "knowledge_templates_industry_idx" ON "knowledge_templates" USING btree ("industry","language");--> statement-breakpoint
GRANT SELECT ON knowledge_templates TO vap_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON knowledge_templates TO vap_admin;
--> statement-breakpoint
-- Starter templates (Knowledge plan K3): brackets mark what each business must write itself.
INSERT INTO knowledge_templates (industry, language, question, answer, kind, sort) VALUES
  ('pest_control', 'es-MX', '¿Cuánto cuesta una fumigación?', 'El precio depende del tamaño del lugar y del tipo de plaga. [Escriba un precio de referencia o explique cómo cotizan, por ejemplo: con una visita sin costo.]', 'price', 10),
  ('pest_control', 'es-MX', '¿Es seguro para niños y mascotas?', '[Explique qué productos usan y cuánto tiempo deben estar fuera las personas y mascotas.] El técnico le da las indicaciones exactas para su caso.', 'safety', 20),
  ('pest_control', 'es-MX', '¿Qué plagas atienden?', 'Atendemos [liste las plagas: cucarachas, hormigas, roedores, termitas, chinches…].', NULL, 30),
  ('pest_control', 'es-MX', '¿Atienden fines de semana?', '[Diga qué días y horarios atienden fines de semana, o que no atienden.]', 'hours', 40),
  ('pest_control', 'es-MX', '¿Hasta dónde llegan?', 'Damos servicio en [liste las ciudades o zonas].', 'coverage', 50),
  ('pest_control', 'es-MX', '¿Cuánto dura el tratamiento?', '[Diga cuánto tiempo toma el servicio y cuánto dura el efecto.]', NULL, 60),
  ('pest_control', 'es-MX', '¿Tienen garantía?', '[Explique la garantía: cuánto dura y qué cubre, o que no ofrecen garantía.]', NULL, 70),
  ('pest_control', 'es-MX', '¿Qué formas de pago aceptan?', 'Aceptamos [efectivo, transferencia, tarjeta…]. [Diga si emiten factura.]', 'payment', 80),
  ('pest_control', 'en-US', 'How much does a treatment cost?', 'The price depends on the size of the place and the type of pest. [Give a starting price or explain how you quote, for example: a free inspection.]', 'price', 10),
  ('pest_control', 'en-US', 'Is it safe for kids and pets?', '[Explain the products you use and how long people and pets should stay out.] The technician gives exact instructions for each case.', 'safety', 20),
  ('pest_control', 'en-US', 'Which pests do you treat?', 'We treat [list the pests: roaches, ants, rodents, termites, bed bugs…].', NULL, 30),
  ('pest_control', 'en-US', 'Do you work on weekends?', '[Say which weekend days and hours you work, or that you don''t.]', 'hours', 40),
  ('pest_control', 'en-US', 'What areas do you serve?', 'We serve [list the cities or areas].', 'coverage', 50),
  ('pest_control', 'en-US', 'How long does the treatment last?', '[Say how long the service takes and how long it keeps working.]', NULL, 60),
  ('pest_control', 'en-US', 'Do you offer a guarantee?', '[Explain the guarantee: how long and what it covers, or that you don''t offer one.]', NULL, 70),
  ('pest_control', 'en-US', 'How can I pay?', 'We accept [cash, card, bank transfer…].', 'payment', 80),
  ('plumbing', 'es-MX', '¿Cuánto cobran por la visita?', '[Diga cuánto cuesta la visita o el diagnóstico, y si se descuenta del trabajo.]', 'price', 10),
  ('plumbing', 'es-MX', '¿Atienden urgencias?', '[Diga si atienden urgencias, en qué horario y si tiene costo extra.]', 'hours', 20),
  ('plumbing', 'es-MX', '¿Hasta dónde llegan?', 'Damos servicio en [liste las ciudades o zonas].', 'coverage', 30),
  ('plumbing', 'es-MX', '¿Qué trabajos hacen?', 'Hacemos [liste los trabajos: fugas, destapes, calentadores, instalaciones…].', NULL, 40),
  ('plumbing', 'es-MX', '¿Tienen garantía?', '[Explique la garantía del trabajo.]', NULL, 50),
  ('plumbing', 'es-MX', '¿Qué formas de pago aceptan?', 'Aceptamos [efectivo, transferencia, tarjeta…]. [Diga si emiten factura.]', 'payment', 60),
  ('plumbing', 'en-US', 'How much is a service call?', '[Say what a visit or diagnosis costs and whether it is credited toward the job.]', 'price', 10),
  ('plumbing', 'en-US', 'Do you handle emergencies?', '[Say whether you handle emergencies, when, and whether it costs extra.]', 'hours', 20),
  ('plumbing', 'en-US', 'What areas do you serve?', 'We serve [list the cities or areas].', 'coverage', 30),
  ('plumbing', 'en-US', 'What jobs do you do?', 'We do [list the jobs: leaks, clogs, water heaters, installations…].', NULL, 40),
  ('plumbing', 'en-US', 'Do you guarantee your work?', '[Explain your work guarantee.]', NULL, 50),
  ('plumbing', 'en-US', 'How can I pay?', 'We accept [cash, card, bank transfer…].', 'payment', 60),
  ('cleaning', 'es-MX', '¿Cuánto cuesta una limpieza?', '[Explique cómo calculan el precio: por hora, por metro o por tipo de limpieza, y un precio de referencia.]', 'price', 10),
  ('cleaning', 'es-MX', '¿Llevan sus propios productos?', '[Diga si llevan productos y equipo, o si los pone el cliente.]', NULL, 20),
  ('cleaning', 'es-MX', '¿Con cuánta anticipación debo agendar?', '[Diga con cuántos días de anticipación conviene pedir el servicio.] Para agendar, llame al teléfono publicado.', 'appointment', 30),
  ('cleaning', 'es-MX', '¿Hasta dónde llegan?', 'Damos servicio en [liste las ciudades o zonas].', 'coverage', 40),
  ('cleaning', 'es-MX', '¿Qué formas de pago aceptan?', 'Aceptamos [efectivo, transferencia, tarjeta…]. [Diga si emiten factura.]', 'payment', 50),
  ('cleaning', 'en-US', 'How much does a cleaning cost?', '[Explain how you price: by hour, by size or by type of cleaning, with a starting price.]', 'price', 10),
  ('cleaning', 'en-US', 'Do you bring your own supplies?', '[Say whether you bring supplies and equipment, or the customer provides them.]', NULL, 20),
  ('cleaning', 'en-US', 'How far ahead should I book?', '[Say how many days ahead customers should book.] To book, call the published phone number.', 'appointment', 30),
  ('cleaning', 'en-US', 'What areas do you serve?', 'We serve [list the cities or areas].', 'coverage', 40),
  ('cleaning', 'en-US', 'How can I pay?', 'We accept [cash, card, bank transfer…].', 'payment', 50);
--> statement-breakpoint
INSERT INTO features (key, name, description, stage, default_enabled, killable) VALUES
  ('knowledge_templates', 'Answer templates', 'Suggested common caller questions for the business''s industry, to add to its answers.', 'ready', true, true)
ON CONFLICT (key) DO NOTHING;
