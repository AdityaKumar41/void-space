from pathlib import Path

ROOT = Path(__file__).resolve().parent
style_source = (ROOT / 'build_document.py').read_text().split("doc.add_heading('Void Space: product and architecture',0)")[0]
style_source = style_source.replace("    p('') .paragraph_format.space_after=Pt(0)\n", '')
exec(compile(style_source, 'document_styles', 'exec'))
doc.styles['Normal'].paragraph_format.line_spacing = 1.05
doc.styles['Normal'].paragraph_format.space_after = Pt(5)
def page(title):
    heading = h(title)
    heading.paragraph_format.page_break_before = True
footer.runs[0].text = 'Void Space product documentation'
_original_p = p
_list_active = False
_next_number_id = 900
_abstract = OxmlElement('w:abstractNum')
_abstract.set(qn('w:abstractNumId'), '900')
_level = OxmlElement('w:lvl'); _level.set(qn('w:ilvl'), '0')
for tag, val in [('start', '1'), ('numFmt', 'decimal'), ('lvlText', '%1.')]:
    el = OxmlElement('w:' + tag); el.set(qn('w:val'), val); _level.append(el)
_abstract.append(_level)
doc.part.numbering_part.element.append(_abstract)
def p(text, style=None):
    global _list_active, _next_number_id
    para = _original_p(text, style)
    if style == 'List Number':
        para.paragraph_format.left_indent = Inches(0.25)
        para.paragraph_format.first_line_indent = Inches(-0.25)
        para.paragraph_format.tab_stops.add_tab_stop(Inches(0.25))
        if not _list_active:
            _next_number_id += 1
            num = OxmlElement('w:num'); num.set(qn('w:numId'), str(_next_number_id))
            aid = OxmlElement('w:abstractNumId'); aid.set(qn('w:val'), '900'); num.append(aid)
            override = OxmlElement('w:lvlOverride'); override.set(qn('w:ilvl'), '0')
            start = OxmlElement('w:startOverride'); start.set(qn('w:val'), '1'); override.append(start); num.append(override)
            doc.part.numbering_part.element.append(num)
        props = para._p.get_or_add_pPr()
        np = OxmlElement('w:numPr')
        level = OxmlElement('w:ilvl'); level.set(qn('w:val'), '0'); np.append(level)
        ni = OxmlElement('w:numId'); ni.set(qn('w:val'), str(_next_number_id)); np.append(ni)
        props.append(np)
    _list_active = style == 'List Number'
    return para

doc.add_heading('Void Space', 0)
p('Product documentation', 'Subtitle')
p('Learning through interactive content, reusable assets and AI-assisted creation.')
p('Void Space is a teaching and learning platform where people can turn an idea, their own notes or a 3D model into an interactive lesson. It brings source material, visual exploration, lesson creation and study into one connected workspace.')
p('An educator can explain a subject through a model and its annotations, build activities around it, review the lesson and choose who can access it. An independent learner can use the same tools to explore a topic, ask questions and keep a personal collection of learning material.')
sub('The problem it addresses')
p('Teaching material often lives across documents, slide decks, model websites and separate quiz tools. A model may look useful but contain no explanation. A written lesson may explain a concept without helping a learner see how its parts relate. Preparing a complete experience means repeatedly connecting those pieces by hand.')
p('Void Space connects the pieces around a lesson. Sources provide context, models and images provide a visual reference, annotations explain what matters, and activities help the learner practise. Reviewed material can be reused instead of recreated for every lesson.')
sub('Two foundations')
table(['Owned learning library','Multimodal AI'],[
('A lasting collection of models, sources, annotations and lessons that users can organize and reuse. External imports retain their attribution and original usage conditions.','An assistant that helps turn material into explanations, lesson drafts and annotation proposals. The broader product direction adds image creation, AI-generated 3D models and voice interaction.')],[3.25,3.25])
sub('A simple example')
p('A teacher wants to explain the human heart. They bring a model and teaching notes into Void Space, label relevant structures, build an explanation and quiz, review the result and share the lesson. Learners explore the model, read the explanations and practise identifying the structures within the same experience.')
p('The following pages explain the product’s users, workspaces, libraries, creation tools, learning experience and sharing model. Planned capabilities are identified where they appear.')

page('Who uses Void Space')
table(['User','What they do','What they get'],[
('Independent learner','Start with a question, use personal sources, explore models and study lessons.','A private place to learn, practise and return to saved material.'),
('Educator or author','Prepare sources, annotate visuals, create lessons, review content and share it.','Reusable teaching material and an interactive lesson that can also be presented or exported.'),
('Institution administrator','Manage membership, invitations and permitted roles within an institution.','Controlled access to institution lessons and a clear separation from personal material.'),
('Asset creator or reviewer','Upload, describe, version and review reusable assets in the asset workspace.','An organized asset catalogue with provenance and licensing records.')],[1.25,2.65,2.6])
sub('Personal and institution spaces')
p('A personal space holds someone’s own learning material and work in progress. An institution space adds membership and role controls, allowing educators to make reviewed lessons available within that institution. Joining an institution does not make every personal source, draft or study record public.')
sub('Two connected workspaces')
p('The learning workspace focuses on understanding and teaching: Ask AI, lessons, a private model library, sources, discovery and progress. The asset workspace focuses on managing reusable assets: uploads, versions, descriptions, review, ownership records and catalogue listings. An asset can support a lesson when the user has the required access and usage rights.')
sub('Where people find their work')
table(['Product area','Purpose'],[
('Ask AI and lessons','Start a conversation, create or revise a draft, and reopen teaching or learning material.'),
('Library and sources','Find reusable models and reference material.'),
('Discover and shared lessons','Find public lessons or open lessons shared with you.'),
('Progress, notifications and settings','Continue learning, see workspace updates and manage your account.')],[2,4.5])

page('The owned library and learning sources')
p('The library is the reusable foundation of Void Space. A model or reference document can support several lessons, and a reviewed annotation can remain useful even when no lesson is open.')
sub('Model library')
p('Users upload a GLB model into their private learning library, open a preview and study it directly. They can inspect the object, add explanations and save annotation revisions. A lesson can then reuse that model and its reviewed labels without requiring the author to repeat the same preparation.')
p('The product also supports Sketchfab discovery and eligible imports through a connected account. Imported material must keep its attribution and licence conditions. A preview link and a retained imported file are different: only content the platform is permitted to retain can become a durable local copy.')
sub('Source library')
p('Sources provide the reference material for explanations and questions. Users can add private notes, supported links, PDF documents, Word documents, PowerPoint files, text and images. Source collections let related material be reused together.')
p('Document processing makes supported text available for lesson creation. Scanned PDFs need a usable text layer in the current experience. An uploaded document does not automatically become a public lesson, and unsupported or inaccessible material may need another format.')
sub('How the library supports a lesson')
table(['Library item','How it is used'],[
('3D model','The visual object learners inspect and interact with.'),
('Annotation','A label and explanation attached to a point or relevant model component.'),
('Source material','Reference passages, notes or images used to support lesson content.'),
('Reviewed asset version','A specific reusable asset revision selected for a lesson.'),
('Lesson release','A reviewed version of the complete learning experience.')],[1.7,4.8])
sub('Continuity and ownership')
p('Void Space’s product goal is to keep permitted, retained material usable if an optional discovery or generation provider becomes unavailable. This does not grant ownership of third-party content or allow copying material against its terms. Credit and usage permissions remain part of the item’s history.')

page('The AI learning and creation assistant')
p('Ask AI gives users a conversational starting point. They can describe a topic, identify the intended audience and lesson duration, then attach relevant notes, sources or a model. The assistant helps prepare material in that context rather than treating every request as an unrelated chat.')
sub('What the assistant helps with')
table(['Request','Expected product result'],[
('Create a lesson','A private draft with objectives, explanations, exploration, practice, questions and recap.'),
('Explain a topic','An explanation that can draw on selected material and be developed into learning content.'),
('Improve a section','A proposed revision to wording, detail, questions or explanations for the author to review.'),
('Annotate a model','Editable proposals for labels, explanations and placement within the model workspace.'),
('Help during study','Contextual assistance around an authorized lesson and its learning activities.')],[1.7,4.8])
sub('The user stays in control')
p('Generated text and annotations are drafts. Users can inspect, edit, apply or discard proposals. They can continue manual editing and reuse saved material when AI is unavailable. Saved conversations and visible task progress help users return to longer requests without treating every refresh as a new task.')
p('Human review matters for factual claims, answer keys, source interpretation and model labels. A plausible-looking label is not proof that a structure has been correctly identified.')
sub('The broader multimodal product')
p('Text assistance is part of the current product. Image generation is a separate capability that is not currently enabled in the documented local setup. It is intended to create supporting illustrations for lessons and explanations.')
p('AI 3D generation is a planned way to turn a prompt or reference image into a model that enters the library for inspection and annotation. Generated geometry still needs review for teaching accuracy and suitability.')
p('Voice is planned for dictation, narration and spoken learning assistance, including supported Indian languages. Language availability will depend on the speech capability and provider. These additions extend the same creation and learning journey; they are not required to open existing material.')

page('The 3D editor and annotation experience')
p('The model workspace lets authors turn a visual object into an explanation. Learners can also study a model directly, selecting its saved pins and reading the associated text without first creating a lesson.')
sub('Inspect a model')
p('Camera controls let users orbit, zoom, frame the object and choose standard viewing angles. Perspective and orthographic views, shading and inspection helpers make it easier to understand shape and placement. The model remains the central visual reference while the explanation appears alongside it.')
sub('Create an annotation')
for text in [
'Open a model and choose the point to explain. Place a pin on its surface or adjust its position with coordinate controls.',
'Give the annotation a clear label and explanation. Where appropriate, associate it with supporting source material.',
'Check the label and location, then save the annotation revision. Undo and redo help with placement changes.',
'Reuse reviewed annotations in a lesson or leave them available for direct model study.'
]: p(text, 'List Number')
sub('Work with AI proposals')
p('The AI panel uses the selected model and saved context to propose annotations. Authors can request help for the whole model or a selected annotation. A proposal remains editable before saving; an older proposal must not silently replace newer manual work.')
sub('Model structure affects interaction')
p('A model made from separate parts can support part-specific interactions when those parts are mapped correctly. A single fused mesh can still carry surface pins, but it does not automatically expose separate anatomical or mechanical components. The editor should make that distinction visible instead of promising an operation the model cannot support.')
sub('Animation and motion')
p('Simple animation authoring is part of the planned editor expansion: using suitable existing clips or arranging move, rotate and scale motion for teaching. Full sculpting, mesh construction, automatic rigging and a general-purpose animation suite are separate from the current annotation editor.')
p('The educational purpose is to explain a structure or sequence. Movement and visual detail should support that explanation rather than imply scientific accuracy by appearance alone.')

page('Building and reviewing a lesson')
p('A lesson brings reference material, explanation, a visual experience and practice into a structured teaching unit. Authors can start manually or ask AI for a first draft, then develop it in the lesson editor.')
sub('What a lesson contains')
table(['Element','Purpose'],[
('Title, audience and objectives','Explain what the lesson covers, who it is for and what the learner should understand.'),
('Duration and section timings','Give the lesson an intentional pace.'),
('Introduction and explanation','Introduce the topic and explain its concepts using selected references.'),
('Exploration','Let learners inspect the model, diagram or other supported visual.'),
('Practice and quiz','Turn the explanation into actions and questions with defined feedback.'),
('Recap','Bring the main learning points together at the end.'),
('Author notes and attribution','Support teaching preparation and preserve credits without exposing private teaching notes as learner content.')],[1.9,4.6])
sub('Editing the experience')
p('Authors can change section text, questions, explanations, timing and visual mappings. AI can help improve a selected part while the lesson remains the author’s editable draft. The editor provides a preview so the author can check how explanations and activities relate to the visual.')
sub('Review before sharing')
p('Review covers four things: facts, quiz answers, visual/component mappings and usage rights. Authors need to check that a question tests the intended objective, its correct answer is accurate, its feedback is useful and its visual target points to the right place.')
sub('Drafts and releases')
p('A draft is work in progress. A release is a reviewed snapshot of the lesson. Editing later produces another revision rather than silently changing the version someone has already opened. This makes sharing, reuse and licensing refer to a specific piece of teaching material.')
p('The result is a learning experience that can be studied privately, shared with a chosen audience, presented or exported using the options available to that user.')

page('Learning, presentation and exports')
sub('Self-paced study')
p('Learners open a lesson from their own collection, a shared lesson, an institution space or public discovery. They move through its sections, explore the visual, complete activities and return to saved progress. The lesson connects explanations to the objects or ideas being studied.')
sub('Interactive practice')
table(['Activity','What the learner does'],[
('Identify','Select the requested target on the visual.'),
('Choice','Choose the correct response or responses.'),
('Order','Arrange items into the intended sequence.'),
('Match','Connect related items.'),
('Operate','Perform a supported action such as isolating or assembling mapped model parts.'),
('Reflection','Think through an open response during practice; it is not a scored quiz answer.')],[1.3,5.2])
p('Activity availability depends on the lesson and visual. Learners receive the material needed to study and answer; private instructor notes and hidden answer keys are separated from that experience. Feedback and contextual assistance help explain results without revealing an unfinished quiz’s answers in advance.')
sub('Presentation mode')
p('An educator can present the lesson as a guided sequence, using its explanations, visuals and activities during teaching. Presentation controls support moving through the material while the model or diagram remains part of the explanation. It is another way to use the same reviewed lesson.')
sub('Progress and recap')
p('Saved study state supports continuing an interrupted lesson. Practice results and mistakes help the learner understand what to revisit, and the recap brings the lesson’s key points together. Institution reporting is limited to the relevant shared learning context rather than exposing all private study.')
sub('Exports')
p('The product provides a learner PDF option and owner-controlled teacher PDF and editable PowerPoint exports. These let users keep a document or presentation version of a lesson. A static export does not reproduce every browser interaction or turn a 3D exercise into an equivalent offline activity.')

page('Sharing, discovery and digital licences')
sub('Choose the audience')
table(['Sharing choice','Who it is for'],[
('Private','The author’s own teaching preparation or personal study.'),
('Selected people','People invited through the lesson’s sharing controls or code, subject to its access rules.'),
('Institution-only','Authorized members of the relevant institution.'),
('Public','People discovering a lesson made available to everyone.')],[1.45,5.05])
p('Sharing a lesson does not turn the entire source library or every private model into public material. Access is tied to the lesson and the visual content it is allowed to use. Discover surfaces public lessons; it is separate from an author’s private drafts.')
sub('What a digital licence records')
p('Void Space connects public lesson releases and licensed assets to digital verification records. These identify the specific content or revision, issuer, chosen terms and transaction details. They help someone check what was published and under which terms.')
p('For public lessons, the available choices are public viewing with all rights reserved, CC BY 4.0 and CC BY-SA 4.0. The selected grant covers the author’s original material; third-party models, quotations and images retain their own conditions.')
sub('Publication and withdrawal')
p('The public lesson flow keeps the release private while its licence is pending. It becomes discoverable after confirmation. Authors can see pending or failed states and use the available recovery controls. Private lessons do not require a blockchain token, and the default public flow does not require the author to connect a browser wallet.')
p('Withdrawing a public release removes its public listing and starts revocation. It cannot erase previous blockchain records, copies already downloaded or permissions already granted under Creative Commons terms.')
sub('What verification means')
p('A fingerprint links a record to a particular version; it does not certify that a lesson is factually correct or that the author owns every included element. Authors still review accuracy and rights. The documented chain integration uses Avalanche Fuji testnet; live public licensing depends on its configuration.')

page('Assets, institutions and everyday use')
sub('The asset workspace')
p('The asset workspace supports reusable content management alongside the learning product. Creators upload an asset, provide descriptive information, maintain versions and submit material for review. Reviewers can assess it before an approved version is listed or licensed.')
p('Catalogue and marketplace surfaces help people discover reusable assets. Ownership, attribution and licence records describe how an asset may be used. A listed asset is distinct from a lesson built around it; access to one does not automatically grant unrestricted rights to the other. Paid marketplace checkout is outside the current release scope.')
sub('Institution membership')
p('Institutions have a controlled workspace with administrators, educators and learners. Administrators manage invitations and membership. Educators create and share reviewed institution lessons. Learners study the material they are authorized to access and can also create personal learning material.')
p('An institution-only lesson is intended for that workspace’s membership. Private material stays separate, and the central platform administration console serves platform operations rather than ordinary classroom teaching.')
sub('Notifications and account controls')
p('Notifications bring learning and workspace updates into an inbox with read and unread views. Settings provide account-related controls, including optional wallet linking when enabled. A wallet is an optional account capability rather than a requirement for ordinary study or lesson authoring.')
sub('Privacy in everyday use')
p('Models, source documents and drafts begin privately. Users choose what to share and should check the content and permissions of each release. Private teaching notes, answer keys and learner responses are treated separately from public verification metadata.')
sub('Working with external services')
p('Some features use connected discovery, AI or speech services. Their availability and terms can affect new imports or generation. The product is designed around retaining permitted material and reviewed outputs in the owned library, so those optional services do not become the only place the learning content exists.')

page('A complete product journey')
sub('Example: teaching how the heart works')
for text in [
'Prepare: the educator creates a personal teaching space or uses their institution membership. They add teaching notes and a permitted heart model to their library.',
'Explain: they inspect the model, add labels for relevant structures and check each explanation against their sources. The annotated model is useful on its own.',
'Compose: they ask the assistant for a lesson suited to their learners, or begin manually. They connect the model to explanations, exploration, practice and quiz sections.',
'Review: they correct facts, inspect annotation placement, confirm answer keys and check the rights of the model and any supporting images.',
'Release and share: they create a reviewed version, choose selected learners or an institution audience, or use public publication with its licence confirmation.',
'Teach and learn: the educator presents the lesson; learners explore it at their own pace, answer questions, see feedback and continue from saved progress.',
'Reuse: the educator keeps the model, annotations and sources for another lesson. A revised lesson becomes another release, and permitted exports provide a document or presentation copy.'
]: p(text,'List Number')
sub('Key product terms')
table(['Term','Meaning'],[
('Source','Reference material used to support an explanation or activity.'),
('Asset or model','Reusable visual content; a model is a 3D object that can be explored.'),
('Annotation','A label and explanation associated with a visual location or component.'),
('Draft','An editable lesson that is still being prepared.'),
('Release','A reviewed snapshot of a lesson revision.'),
('Workspace','The personal or institution context that governs membership and access.'),
('Digital licence','A version-specific publication and terms record, separate from factual review.')],[1.25,5.25])
p('Product scope note: image generation, AI-generated 3D assets, voice and expanded motion authoring are described as additions where relevant. This guide does not imply that every planned capability is already available.')
doc.core_properties.title='Void Space — Product Documentation'
doc.core_properties.subject='Product overview, features and user journeys'
doc.core_properties.author=''
doc.core_properties.comments=''
doc.save(ROOT / 'Void-Space-Product-Documentation.docx')
print(ROOT / 'Void-Space-Product-Documentation.docx')
