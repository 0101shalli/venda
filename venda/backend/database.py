import os
import sqlite3
import tempfile
from contextlib import contextmanager
from pathlib import Path

from sqlmodel import SQLModel, create_engine, Session


def get_data_directory() -> Path:
    env_path = os.getenv("STORE_DB_PATH")
    if env_path:
        return Path(env_path).expanduser().resolve()

    if os.name == "nt":
        base = os.getenv("APPDATA", Path.home() / "AppData" / "Roaming")
    else:
        base = os.getenv("XDG_CONFIG_HOME", Path.home() / ".config")

    return Path(base) / "GeneralStoreIMS"


def is_venda2_db(path) -> bool:
    """True if Venda 2 has upgraded this file (only Venda 2 uses Alembic)."""
    if not os.path.isfile(path):
        return False
    conn = sqlite3.connect(str(path))
    try:
        return conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'alembic_version'"
        ).fetchone() is not None
    finally:
        conn.close()


def convert_venda2_db(source, target) -> None:
    """Write the data of a Venda 2 database to `target` in this version's layout.

    `source` is only read. `target` appears only once the copy is complete.
    """
    try:
        from . import models  # noqa: F401  (registers the tables)
    except (ImportError, SystemError):
        import models  # noqa: F401

    handle, temporary = tempfile.mkstemp(suffix=".tmp", dir=os.path.dirname(str(target)))
    os.close(handle)
    try:
        new_engine = create_engine(f"sqlite:///{temporary}".replace("\\", "/"))
        SQLModel.metadata.create_all(new_engine)
        new_engine.dispose()

        conn = sqlite3.connect(temporary, isolation_level=None)
        try:
            conn.execute("ATTACH DATABASE ? AS venda2", (str(source),))
            conn.execute("BEGIN")  # one consistent view of the source
            for table in SQLModel.metadata.sorted_tables:
                present = {row[1] for row in conn.execute(f'PRAGMA venda2.table_info("{table.name}")')}
                columns = [c for c in table.columns if c.name in present]
                if not columns:
                    continue
                values, defaults, required = [], [], []
                for column in columns:
                    if column.nullable or column.primary_key:
                        values.append(f'"{column.name}"')
                    elif column.default is not None and column.default.is_scalar:
                        values.append(f'COALESCE("{column.name}", ?)')
                        defaults.append(column.default.arg)
                    else:
                        values.append(f'"{column.name}"')
                        required.append(f'"{column.name}" IS NOT NULL')
                names = ", ".join(f'"{c.name}"' for c in columns)
                copied = conn.execute(
                    f'INSERT INTO main."{table.name}" ({names}) SELECT {", ".join(values)} '
                    f'FROM venda2."{table.name}" WHERE {" AND ".join(required) or "1"}', defaults).rowcount
                total = conn.execute(f'SELECT COUNT(*) FROM venda2."{table.name}"').fetchone()[0]
                if copied != total:
                    print(f"{total - copied} rows of {table.name} exist only in Venda 2 and were not copied.")
            conn.execute("COMMIT")
        finally:
            conn.close()
        os.replace(temporary, target)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def get_database_file(data_dir: Path) -> Path:
    """The database file to use.

    Venda 2 uses the same folder and file name, and its layout does not work
    here. Once it has upgraded store_data.db, that file is left to it and this
    version continues with its own copy, which it keeps using from then on.
    """
    shared, own = data_dir / "store_data.db", data_dir / "store_data_v1.db"
    if not own.exists():
        if not is_venda2_db(shared):
            return shared
        convert_venda2_db(shared, own)
        print(f"{shared} now belongs to Venda 2. This version continues with a copy: {own}")
    return own


def get_database_url() -> str:
    data_dir = get_data_directory()
    data_dir.mkdir(parents=True, exist_ok=True)
    db_file = get_database_file(data_dir)
    return f"sqlite:///{db_file}".replace("\\", "/")


engine = create_engine(get_database_url(), connect_args={"check_same_thread": False})


def create_db_and_tables() -> None:
    # Ensure model modules are imported so SQLModel's metadata is populated
    # (deferred import avoids circular imports at module load time).
    try:
        from . import models  # noqa: F401  (import for side-effects: table registrations)
    except Exception:
        pass

    # Call create_all dynamically to avoid static analysis issues
    metadata = getattr(SQLModel, "metadata", None)
    create_all_fn = getattr(metadata, "create_all", None)
    if callable(create_all_fn):
        create_all_fn(engine)
        return

    # Fallback: try models module for metadata
    try:
        models_meta = getattr(models, "metadata", None)
        create_all_fn = getattr(models_meta, "create_all", None)
        if callable(create_all_fn):
            create_all_fn(engine)
            return
    except NameError:
        # models not imported; nothing to do
        pass

    raise RuntimeError(
        "Unable to find 'metadata.create_all'. Ensure 'sqlmodel'/'sqlalchemy' is installed and models are defined."
    )


@contextmanager
def get_session():
    """Context manager for database sessions."""
    session = Session(engine)
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
