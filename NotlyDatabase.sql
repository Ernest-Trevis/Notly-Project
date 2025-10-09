Create database Notly_db;
use Notly_db;

Create table Users (
user_id int auto_increment primary key,
user_name varchar (255) not null,
email varchar(255) unique not null,
user_password varchar(255) not null,
user_role varchar(255) not null
);

Create table Texts (
text_id int auto_increment primary key,
user_id int references Users(user_id),
texts varchar(255)
);

Create table Feedback (
feedback_id int auto_increment primary key,
user_id int references Users(user_id),
feedback varchar(255)
);

Insert into Users(user_id, user_name, email, user_password, user_role)
Values ();

Insert into Texts(text_id, user_id, texts)
Values ();

Insert into Feedback(feedback_id, user_id, feedback)
Values ();

--Possible Queries (to be added later)

Select * from Users;
Select * from Texts;
Select * from Feedback;
