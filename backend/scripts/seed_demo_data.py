"""Seed script for Open Library Studio with realistic demo academic data.
All demo data is labeled with is_demo=True.
"""

from __future__ import annotations

import asyncio
import sys
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

# Add parent directory to sys.path so app imports work
sys.path.insert(0, ".")

from app.auth.models import User
from app.catalogue.models import Author, Book, BookAuthor, BookCopy, CopyStatus
from app.catalogue.service import create_book
from app.catalogue.schemas import BookCreate, BookCopyCreate
from app.circulation.models import BorrowRecord, BorrowStatus
from app.core.database import async_session_factory, init_db
from app.core.security import hash_password
from app.search.models import SearchEvent


DEMO_USERS = [
    {
        "email": "admin@rnsit.ac.in",
        "password": "AdminPassword@123",
        "full_name": "Library Administrator",
        "role": "admin",
    },
    {
        "email": "librarian@rnsit.ac.in",
        "password": "LibrarianPassword@123",
        "full_name": "Chief Librarian (RNSIT)",
        "role": "librarian",
    },
    {
        "email": "student1@rnsit.ac.in",
        "password": "StudentPassword@123",
        "full_name": "Aarav Sharma (5th Sem CSE)",
        "role": "student",
    },
    {
        "email": "student2@rnsit.ac.in",
        "password": "StudentPassword@123",
        "full_name": "Diya Patel (5th Sem ISE)",
        "role": "student",
    },
]

DEMO_BOOKS = [
    {
        "title": "Introduction to Algorithms (CLRS)",
        "isbn": "978-0262033848",
        "subject": "Computer Science",
        "classification": "005.1 COR",
        "publisher": "MIT Press",
        "publication_year": 2009,
        "author_names": ["Thomas H. Cormen", "Charles E. Leiserson", "Ronald L. Rivest", "Clifford Stein"],
        "description": "Comprehensive reference and textbook on modern algorithm design, analysis, and asymptotic notation.",
        "copies_count": 4,
    },
    {
        "title": "Database System Concepts",
        "isbn": "978-0078022159",
        "subject": "Computer Science",
        "classification": "005.74 SIL",
        "publisher": "McGraw-Hill",
        "publication_year": 2019,
        "author_names": ["Abraham Silberschatz", "Henry F. Korth", "S. Sudarshan"],
        "description": "Fundamental concepts of database management, relational algebra, SQL, indexing, and transaction processing.",
        "copies_count": 3,
    },
    {
        "title": "Operating System Concepts",
        "isbn": "978-1119800361",
        "subject": "Computer Science",
        "classification": "005.43 SIL",
        "publisher": "Wiley",
        "publication_year": 2021,
        "author_names": ["Abraham Silberschatz", "Peter B. Galvin", "Greg Gagne"],
        "description": "Core principles of operating systems including processes, threads, CPU scheduling, memory management, and file systems.",
        "copies_count": 3,
    },
    {
        "title": "Computer Networking: A Top-Down Approach",
        "isbn": "978-0136681557",
        "subject": "Computer Networks",
        "classification": "004.6 KURO",
        "publisher": "Pearson",
        "publication_year": 2020,
        "author_names": ["James F. Kurose", "Keith W. Ross"],
        "description": "Layered protocol stack perspective of the internet from the application layer down to the physical layer.",
        "copies_count": 4,
    },
    {
        "title": "Artificial Intelligence: A Modern Approach",
        "isbn": "978-0134610993",
        "subject": "Artificial Intelligence",
        "classification": "006.3 RUS",
        "publisher": "Pearson",
        "publication_year": 2020,
        "author_names": ["Stuart Russell", "Peter Norvig"],
        "description": "The definitive textbook on artificial intelligence, search algorithms, knowledge representation, and probabilistic reasoning.",
        "copies_count": 5,
    },
    {
        "title": "Machine Learning",
        "isbn": "978-0070428072",
        "subject": "Machine Learning",
        "classification": "006.3 MIT",
        "publisher": "McGraw-Hill",
        "publication_year": 1997,
        "author_names": ["Tom M. Mitchell"],
        "description": "Foundational machine learning text introducing decision trees, neural networks, Bayesian learning, and computational learning theory.",
        "copies_count": 3,
    },
    {
        "title": "Deep Learning",
        "isbn": "978-0262035613",
        "subject": "Deep Learning",
        "classification": "006.3 GOO",
        "publisher": "MIT Press",
        "publication_year": 2016,
        "author_names": ["Ian Goodfellow", "Yoshua Bengio", "Aaron Courville"],
        "description": "Textbook covering deep feedforward networks, regularization, convolutional neural networks, and generative models.",
        "copies_count": 3,
    },
    {
        "title": "Design Patterns: Elements of Reusable Object-Oriented Software",
        "isbn": "978-0201633610",
        "subject": "Software Engineering",
        "classification": "005.12 GAM",
        "publisher": "Addison-Wesley",
        "publication_year": 1994,
        "author_names": ["Erich Gamma", "Richard Helm", "Ralph Johnson", "John Vlissides"],
        "description": "Classic Gang of Four catalog of 23 software design patterns including Creational, Structural, and Behavioral patterns.",
        "copies_count": 2,
    },
]


async def seed() -> None:
    print("Initializing database...")
    await init_db()

    async with async_session_factory() as session:
        # 1. Seed Users
        print("\n--- Seeding Users ---")
        user_map = {}
        for u_data in DEMO_USERS:
            res = await session.execute(select(User).where(User.email == u_data["email"]))
            existing = res.scalar_one_or_none()
            if not existing:
                u = User(
                    email=u_data["email"],
                    password_hash=hash_password(u_data["password"]),
                    name=u_data["full_name"],
                    role=u_data["role"],
                    is_active=True,
                )
                session.add(u)
                await session.flush()
                user_map[u_data["email"]] = u
                print(f"Created user: {u.email} ({u.role})")
            else:
                user_map[u_data["email"]] = existing
                print(f"User exists: {existing.email}")

        await session.commit()

        # 2. Seed Books & Copies
        print("\n--- Seeding Books & Copies ---")
        created_books = []
        for b_data in DEMO_BOOKS:
            res = await session.execute(select(Book).where(Book.isbn == b_data["isbn"]))
            existing_book = res.scalar_one_or_none()
            if not existing_book:
                book = await create_book(
                    session,
                    BookCreate(
                        title=b_data["title"],
                        isbn=b_data["isbn"],
                        subject=b_data["subject"],
                        classification=b_data["classification"],
                        publisher=b_data["publisher"],
                        publication_year=b_data["publication_year"],
                        description=b_data["description"],
                        author_names=b_data["author_names"],
                        is_demo=True,
                    ),
                )
                # Add copies
                copies = [
                    BookCopyCreate(
                        copy_number=i + 1,
                        location=f"Stack {b_data['subject'][:3].upper()}-Shelf {i+1}",
                        status="available",
                    )
                    for i in range(b_data["copies_count"])
                ]
                from app.catalogue.service import add_book_copies
                await add_book_copies(session, book.id, copies)
                created_books.append(book)
                print(f"Created book: {book.title} ({b_data['copies_count']} copies)")
            else:
                created_books.append(existing_book)
                print(f"Book exists: {existing_book.title}")

        # 3. Seed Sample Circulation (Active & Overdue)
        print("\n--- Seeding Sample Circulation ---")
        student1 = user_map.get("student1@rnsit.ac.in")
        student2 = user_map.get("student2@rnsit.ac.in")
        librarian = user_map.get("librarian@rnsit.ac.in")

        if student1 and created_books:
            # Check if active loan already exists
            res = await session.execute(
                select(BorrowRecord).where(BorrowRecord.user_id == student1.id)
            )
            if not res.scalars().first():
                # Issue 1 active book to student 1 (CLRS copy 1)
                first_book_copies = (
                    await session.execute(
                        select(BookCopy).where(BookCopy.book_id == created_books[0].id)
                    )
                ).scalars().all()

                if first_book_copies:
                    copy = first_book_copies[0]
                    copy.status = CopyStatus.BORROWED
                    now = datetime.now(timezone.utc)
                    rec1 = BorrowRecord(
                        user_id=student1.id,
                        copy_id=copy.id,
                        issued_by_id=librarian.id if librarian else None,
                        borrow_date=now - timedelta(days=5),
                        due_date=now + timedelta(days=9),
                        renewal_count=0,
                        status=BorrowStatus.ACTIVE,
                    )
                    session.add(rec1)
                    print(f"Issued '{created_books[0].title}' copy #{copy.copy_number} to {student1.name}")

                # Issue 1 overdue book to student 2 (Database Systems)
                if len(created_books) > 1 and student2:
                    second_book_copies = (
                        await session.execute(
                            select(BookCopy).where(BookCopy.book_id == created_books[1].id)
                        )
                    ).scalars().all()
                    if second_book_copies:
                        copy2 = second_book_copies[0]
                        copy2.status = CopyStatus.BORROWED
                        now = datetime.now(timezone.utc)
                        rec2 = BorrowRecord(
                            user_id=student2.id,
                            copy_id=copy2.id,
                            issued_by_id=librarian.id if librarian else None,
                            borrow_date=now - timedelta(days=20),
                            due_date=now - timedelta(days=6),  # 6 days overdue!
                            renewal_count=1,
                            status=BorrowStatus.ACTIVE,
                        )
                        session.add(rec2)
                        print(f"Issued (Overdue) '{created_books[1].title}' copy #{copy2.copy_number} to {student2.name}")

        # 4. Seed Sample Search Events
        print("\n--- Seeding Search Events ---")
        sample_queries = [
            ("algorithms clrs", 1),
            ("operating systems silberschatz", 1),
            ("machine learning", 2),
            ("artificial intelligence russell", 1),
            ("compiler design ullman", 0),  # Not in catalogue (gap!)
            ("distributed systems tanenbaum", 0),  # Gap!
            ("computer networks kurose", 1),
            ("quantum computing", 0),  # Gap!
        ]
        for q, count in sample_queries:
            session.add(
                SearchEvent(
                    query=q,
                    results_count=count,
                    source="catalogue",
                    user_role="student",
                )
            )

        await session.commit()
        print("\nSeed completed successfully!")
        print("\nDemo Credentials:")
        print("  Admin:     admin@rnsit.ac.in     / AdminPassword@123")
        print("  Librarian: librarian@rnsit.ac.in / LibrarianPassword@123")
        print("  Student 1: student1@rnsit.ac.in  / StudentPassword@123")
        print("  Student 2: student2@rnsit.ac.in  / StudentPassword@123")


if __name__ == "__main__":
    asyncio.run(seed())
