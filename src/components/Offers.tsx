useEffect(() => {
    if (!modal || !form.client_id) {
      setClientContacts([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('client_contact_links')
        .select(`
          id,
          department,
          is_primary,
          status,
          contact_people (
            id,
            first_name,
            last_name,
            email,
            whatsapp,
            status
          )
        `)
        .eq('client_id', form.client_id)
        .eq('status', 'active')
        .order('is_primary', { ascending: false });

      if (cancelled) return;

      if (error) {
        setPageError(error.message);
        setClientContacts([]);
        return;
      }

      const list: ContactOption[] = (data || [])
        .map((row: any) => {
          const person = Array.isArray(row.contact_people)
            ? row.contact_people[0]
            : row.contact_people;

          if (!person) return null;

          return {
            id: person.id,
            full_name: `${person.first_name} ${person.last_name}`.trim(),
            department: row.department,
            is_primary: row.is_primary,
            status: person.status,
          };
        })
        .filter(Boolean) as ContactOption[];

      setClientContacts(list);

      const principal = list.find(
        (contact) =>
          contact.is_primary && contact.status === 'active'
      );

      setForm((current) => ({
        ...current,
        contact_id:
          current.contact_id &&
          list.some((contact) => contact.id === current.contact_id)
            ? current.contact_id
            : principal?.id || '',
      }));
    })();
    return () => {
      cancelled = true;
    };
  }, [modal, form.client_id]);
