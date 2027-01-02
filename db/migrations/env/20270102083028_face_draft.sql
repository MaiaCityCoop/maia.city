-- A branch that is still a draft: the account whose it is. Nobody else sees it until they say that
-- it is good (face.approve), and then it is a branch like any other.
ALTER TABLE engine_ref ADD COLUMN draft_of text;
